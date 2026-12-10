import { spawn } from 'node:child_process'
import { mkdtemp, readFile, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join } from 'node:path'

const formats = new Map([['.mp4','mov'],['.mov','mov'],['.m4v','mov'],['.mkv','matroska'],['.webm','matroska']])
const styleNames = new Set(['dynamic','clean','cinematic'])
const eligible = (name) => /^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,89}$/u.test(name)
const f = (n) => Number(n).toFixed(4).replace(/0+$/, '').replace(/\.$/, '')
const safeText = (s, max = 90) => typeof s === 'string'
  ? s.replace(/[\\{}\p{Cc}]/gu,' ').replace(/\s+/g,' ').trim().slice(0,max)
  : ''

export function runMedia(exe, args, { signal, cwd, limit = 65536, timeout = 12 * 60_000 } = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
    /^(path|pathext|systemroot|windir|home|temp|tmp|localappdata|xdg_cache_home|fontconfig_path|fontconfig_file)$/i.test(name)))
  return new Promise((resolve, reject) => {
    const job = spawn(exe, args, { cwd, env, shell: false, windowsHide: true, stdio: ['ignore','pipe','pipe'],
      signal: AbortSignal.any([signal ?? new AbortController().signal, AbortSignal.timeout(timeout)]) })
    const out = []
    let size = 0
    job.stdout.on('data', (chunk) => { size += chunk.length; if (size <= limit) out.push(chunk); else job.kill() })
    job.stderr.resume()
    job.once('error', (error) => reject(error.code === 'ENOENT'
      ? new Error('Install a full FFmpeg build with ffmpeg and ffprobe on PATH.') : error))
    job.once('close', code => code === 0 && size <= limit
      ? resolve(Buffer.concat(out).toString('utf8'))
      : reject(new Error(exe + ' could not read or render the media. Check the files and FFmpeg build.')))
  })
}

async function boundFile(directory, name, maxBytes) {
  if (!eligible(name)) throw new Error('Unsupported media filename.')
  const path = await realpath(join(directory,name))
  if (dirname(path) !== directory || basename(path).toLowerCase() !== name.toLowerCase()) {
    throw new Error('Linked files outside the project are not accepted.')
  }
  const info = await stat(path)
  if (!info.isFile() || info.size < 1 || info.size > maxBytes) throw new Error('One of the project files is empty or too large.')
  return { path, name, bytes:info.size, mtime:info.mtimeMs, inode:info.ino }
}
async function checkAsset(asset) {
  const current = await boundFile(dirname(asset.path),asset.name,asset.bytes)
  if (current.path !== asset.path || current.bytes !== asset.bytes ||
      current.mtime !== asset.mtime || current.inode !== asset.inode) {
    throw new Error('Project media changed; prepare a new edit before exporting.')
  }
}
function formatArgs(format) {
  return ['-protocol_whitelist','file','-f',format,...(format === 'mov' ? ['-enable_drefs','0'] : [])]
}

function clockSeconds(h,m,s,ms) {
  return Number(h)*3600 + Number(m)*60 + Number(s) + Number(ms)/1000
}
export function parseCaptions(srt) {
  const result = []
  for (const block of srt.replace(/^\uFEFF/,'').trim().split(/\r?\n\s*\r?\n/)) {
    const lines = block.split(/\r?\n/)
    const at = lines.findIndex(x=>x.includes('-->'))
    if (at < 0) continue
    const m = /^\s*(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[,.](\d{3})/.exec(lines[at])
    if (!m) continue
    const start = clockSeconds(...m.slice(1,5))
    const end = clockSeconds(...m.slice(5,9))
    const linesText = lines.slice(at+1,at+3).map(l=>safeText(l.replace(/<[^>]+>/g,''),64)).filter(Boolean)
    if (start < end && linesText.length) result.push({start,end,text:linesText.join('\\N')})
    if (result.length >= 250) break
  }
  return result
}

export function allocateClips(clips, seconds, cross) {
  const allocations = clips.map(()=>0)
  let remaining = seconds + cross * (clips.length-1)
  // Share time fairly, re-allocating unused time when a source is shorter.
  for (let pass=0; pass<=clips.length && remaining>0.00001; pass++) {
    const open = clips.map((c,i)=>c.available - allocations[i] > 0.00001 ? i : -1).filter(i=>i>=0)
    if (!open.length) break
    const share = remaining/open.length
    for (const i of open) {
      const amount = Math.min(share,clips[i].available - allocations[i])
      allocations[i] += amount
      remaining -= amount
    }
  }
  return allocations.map((d)=>Math.floor((d+0.00001)*30)/30)
}

export async function planMontage({ root, project, seconds, orientation, style }, signal, run = runMedia) {
  if (!eligible(project) || project.length > 64 || !['vertical','landscape','square'].includes(orientation) ||
      !styleNames.has(style) || !Number.isInteger(seconds) || seconds < 6 || seconds > 90) throw new Error('Choose a project folder, format and 6–90 seconds.')
  const base = await realpath(root)
  const directory = await realpath(join(base,project)).catch(()=>{throw new Error('Put your clips inside Videos / ' + project + ' first.')})
  if (dirname(directory) !== base || basename(directory).toLowerCase() !== project.toLowerCase()) throw new Error('Choose a project folder directly inside Videos.')
  const contents = await readdir(directory,{withFileTypes:true})
  const names = contents.filter(x=>x.isFile() && eligible(x.name) && formats.has(extname(x.name).toLowerCase()))
    .map(x=>x.name).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
  if (!names.length) throw new Error('No supported video clips were found in the project folder.')
  if (names.length>8) throw new Error('Use up to eight source video clips per project.')
  const visible = new Map(contents.filter(x=>x.isFile()).map(x=>[x.name.toLowerCase(),x.name]))
  const optional = async (name,max) => visible.has(name) ? boundFile(directory,visible.get(name),max) : null
  const configFile = await optional('edit.json',16000)
  let config = {}
  if (configFile) {
    try { config = JSON.parse(await readFile(configFile.path,'utf8')) }
    catch { throw new Error('edit.json is not valid JSON.') }
    if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('edit.json must contain a JSON object.')
  }
  const order = config.order
  const chosen = order === undefined ? names : order
  if (!Array.isArray(chosen) || !chosen.length || chosen.length>8 || new Set(chosen).size !== chosen.length ||
      chosen.some(name=>!names.includes(name))) throw new Error('The configured order must contain unique video filenames from this project.')
  const musicName = ['music.mp3','music.wav','music.m4a'].find(x=>visible.has(x))
  const music = musicName ? await optional(musicName,64*1024*1024) : null
  if (music) music.format = {'.mp3':'mp3','.wav':'wav','.m4a':'mov'}[extname(music.name).toLowerCase()]
  const logo = await optional('logo.png',5*1024*1024)
  const captionFile = await optional('captions.srt',128000)
  const captions = captionFile ? parseCaptions(await readFile(captionFile.path,'utf8')) : []
  if (captionFile && !captions.length) throw new Error('captions.srt has no valid timed captions.')
  const clips = []
  for (const name of chosen) {
    signal.throwIfAborted()
    const asset = await boundFile(directory,name,1024*1024*1024)
    const format = formats.get(extname(name).toLowerCase())
    let probe
    try {
      probe = JSON.parse(await run('ffprobe',['-v','error',...formatArgs(format),'-show_entries','format=duration:stream=codec_type,duration,width,height','-of','json',asset.path],
        {signal,timeout:15_000}))
    } catch (err) { if (signal.aborted) throw err; throw new Error(err.message + ' Source: ' + name) }
    const video = probe.streams?.find(s=>s.codec_type==='video')
    const duration = Number(video?.duration || probe.format?.duration)
    if (!video || !video.width || !video.height || video.width*video.height>34_000_000 ||
        !Number.isFinite(duration) || duration<0.8) throw new Error('Use valid video clips at least one second long: ' + name)
    clips.push({...asset,format,available:Math.min(duration,seconds),audio:probe.streams.some(s=>s.codec_type==='audio')})
  }
  const cross = clips.length===1 || config.transition==='cuts' ? 0 : style==='cinematic' ? 0.4 : 0.23
  const amounts = allocateClips(clips,seconds,cross)
  const planned = clips.map((clip,i)=>({...clip,duration:amounts[i]}))
  const duration = planned.reduce((s,c)=>s+c.duration,0) - cross*(planned.length-1)
  if (duration < 0.7) throw new Error('The source footage is too short.')
  return {
    project, orientation, style, clips:planned, cross,duration,music,logo,captions,
    fit: config.fit==='contain' ? 'contain' : 'cover',
    hook: safeText(config.hook) || safeText(project),
    end: config.endCard === false ? '' : safeText(config.endCard) || safeText(project),
    brand: safeText(config.brand,32),
    grade: config.grade!==false,
  }
}

function stamp(s) {
  const units = Math.max(0,Math.round(s*100))
  return [Math.floor(units/360000),String(Math.floor(units/6000)%60).padStart(2,'0'),String(Math.floor(units/100)%60).padStart(2,'0')].join(':') + '.' + String(units%100).padStart(2,'0')
}
function subtitles(plan,w,h) {
  const font = Math.max(12, Math.round(w*0.052))
  const style = (name,size,weight,align,margin,color) =>
    ['Style: '+name,'Arial',size,color,'&H0022D3F1','&H00101720','&H70101720',weight,0,0,0,100,100,0,0,1,Math.round(w*0.004),1,align,Math.round(w*0.07),Math.round(w*0.07),margin,1].join(',')
  const event = (start,end,kind,text,effects='') => 'Dialogue: 0,'+stamp(start)+','+stamp(end)+','+kind+',,0,0,0,,'+effects+text
  const events = []
  if (plan.hook) events.push(event(0,Math.min(plan.duration,2.0),'Hook',plan.hook,'{\\fad(160,280)}'))
  if (plan.brand) events.push(event(0,plan.duration,'Brand',plan.brand,'{\\fad(180,150)}'))
  if (plan.end && plan.duration>3) events.push(event(plan.duration-1.4,plan.duration,'Hook',plan.end,'{\\fad(200,190)}'))
  for (const c of plan.captions) if (c.start<plan.duration) events.push(event(c.start,Math.min(c.end,plan.duration),'Subtitle',c.text,'{\\fad(80,90)}'))
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${w}
PlayResY: ${h}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
${style('Hook',Math.round(font*1.44),-1,5,0,'&H00FFFFFF')}
${style('Brand',Math.round(font*0.68),-1,7,Math.round(h*0.055),'&H00FCE1A2')}
${style('Subtitle',font,-1,2,Math.round(h*0.16),'&H00FFFFFF')}

[Events]
Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
${events.join('\n')}
`
}

function canvas(orientation, preview) {
  const short = preview ? 360 : 1080
  const long = preview ? 640 : 1920
  return orientation==='vertical' ? [short,long] : orientation==='landscape' ? [long,short] : [short,short]
}
export function renderGraph(plan,w,h) {
  const chains = []
  const inputs = []
  const pans = plan.style!=='clean' && plan.fit==='cover'
  const [scaledW,scaledH] = pans ? [Math.ceil(w*1.08/2)*2,Math.ceil(h*1.08/2)*2] : [w,h]
  for (const [i,c] of plan.clips.entries()) {
    inputs.push(...formatArgs(c.format),'-threads','2','-t',f(c.duration+0.3),'-i',c.path)
    const duration=f(c.duration)
    const cropX=pans ? "(in_w-out_w)*("+ (i%2===0?'0.32+0.32':'0.68-0.32') +"*min(t/"+duration+",1))" : '(in_w-out_w)/2'
    const fit=plan.fit==='contain'
      ? `scale=${w}:${h}:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=0x081019`
      : `scale=${scaledW}:${scaledH}:force_original_aspect_ratio=increase:force_divisible_by=2,crop=${w}:${h}:x='${cropX}':y=(in_h-out_h)/2`
    const grade=plan.grade && plan.style!=='clean' ? (plan.style==='cinematic' ? ',eq=contrast=1.10:brightness=-0.025:saturation=0.92' : ',eq=contrast=1.06:saturation=1.15') : ''
    chains.push(`[${i}:v:0]${fit},setsar=1,format=yuv444p${grade},tpad=stop_mode=clone:stop_duration=0.2,trim=duration=${duration},setpts=PTS-STARTPTS,fps=30[v${i}]`)
    const audio = c.audio ? `[${i}:a:0]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad=whole_dur=${duration}` : 'anullsrc=r=48000:cl=stereo'
    chains.push(`${audio},atrim=duration=${duration},asetpts=PTS-STARTPTS[a${i}]`)
  }
  let v='v0'
  let a='a0'
  let elapsed=plan.clips[0].duration
  if (plan.clips.length>1 && plan.cross===0) {
    chains.push(plan.clips.map((_c,i)=>`[v${i}][a${i}]`).join('')+`concat=n=${plan.clips.length}:v=1:a=1[vcut][acut]`)
    v='vcut'; a='acut'
  } else for (let i=1;i<plan.clips.length;i++) {
    const transition=plan.style==='dynamic' ? ['fade','wipeleft','smoothright'][i%3] : 'fade'
    chains.push(`[${v}][v${i}]xfade=transition=${transition}:duration=${f(plan.cross)}:offset=${f(elapsed-plan.cross)},format=yuv444p,fps=30[xv${i}]`)
    chains.push(`[${a}][a${i}]acrossfade=d=${f(plan.cross)}:c1=tri:c2=tri[xa${i}]`)
    v='xv'+i; a='xa'+i; elapsed += plan.clips[i].duration-plan.cross
  }
  let next=plan.clips.length
  if (plan.logo) {
    inputs.push('-protocol_whitelist','file','-f','image2','-pattern_type','none','-i',plan.logo.path)
    chains.push(`[${next++}:v:0]scale=${Math.round(w*0.17)}:${Math.round(h*0.105)}:force_original_aspect_ratio=decrease,format=rgba[log]`)
    chains.push(`[${v}][log]overlay=W-w-${Math.round(w*0.065)}:${Math.round(h*0.055)}:eof_action=repeat[branded]`)
    v='branded'
  }
  chains.push(`[${v}]ass=overlays.ass,format=yuv420p[vout]`)
  const dur=f(plan.duration)
  chains.push(`[${a}]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,acompressor=threshold=0.22:ratio=2.3,atrim=duration=${dur}[bed]`)
  if (plan.music) {
    inputs.push('-stream_loop','-1',...formatArgs(plan.music.format),'-t',dur,'-i',plan.music.path)
    chains.push('[bed]asplit=2[voice][key]')
    chains.push(`[${next}:a:0]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=0.20,atrim=duration=${dur},afade=t=in:d=0.18,afade=t=out:st=${f(Math.max(0,plan.duration-0.55))}:d=0.55[music]`)
    chains.push('[music][key]sidechaincompress=threshold=0.045:ratio=7:attack=20:release=280[ducked]')
    chains.push('[voice][ducked]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.93[aout]')
  } else chains.push('[bed]alimiter=limit=0.93[aout]')
  return { graph: chains.join(';\n'), inputs }
}

export async function renderMontage(plan,{ root, preview, signal, run=runMedia }) {
  for (const asset of [...plan.clips,plan.logo,plan.music].filter(Boolean)) await checkAsset(asset)
  const directory=await mkdtemp(join(await realpath(root),'JARVIS-montage-'))
  const output=join(directory,preview ? 'preview.mp4' : 'final.mp4')
  const [w,h]=canvas(plan.orientation,preview)
  let done=false
  try {
    const {inputs,graph}=renderGraph(plan,w,h)
    await writeFile(join(directory,'overlays.ass'),subtitles(plan,w,h),{flag:'wx'})
    await writeFile(join(directory,'timeline.ffgraph'),graph,{flag:'wx'})
    await writeFile(join(directory,'edit-report.json'),JSON.stringify({
      project:plan.project, orientation:plan.orientation, style:plan.style, width:w,height:h,
      duration:plan.duration, clips:plan.clips.map(({name,duration})=>({name,duration})),
      hasCaptions:plan.captions.length>0,music:plan.music?.name??null,logo:plan.logo?.name??null,
    },null,2),{flag:'wx'})
    signal.throwIfAborted()
    await run('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-n','-filter_complex_threads','1',
      ...inputs,'-filter_complex_script','timeline.ffgraph','-map','[vout]','-map','[aout]','-map_metadata','-1',
      '-t',f(plan.duration),'-c:v','libx264','-threads','3','-preset',preview?'ultrafast':'veryfast','-crf',preview?'25':'19',
      '-c:a','aac','-b:a','160k','-movflags','+faststart',output],{cwd:directory,signal})
    signal.throwIfAborted()
    if (!(await stat(output)).size) throw new Error('FFmpeg did not produce a video.')
    done=true
    return { output,width:w,height:h,duration:plan.duration,report:join(directory,'edit-report.json') }
  } finally { if (!done) await rm(directory,{recursive:true,force:true}).catch(()=>{}) }
}
