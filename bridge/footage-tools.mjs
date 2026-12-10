import { execFile } from 'node:child_process'
import { lstat, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { extname, join } from 'node:path'
import { promisify } from 'node:util'
import { buildSubtitleDraft } from './footage-captions.mjs'

const run = promisify(execFile)
const MAX_SECONDS = 180
const formats = { '.mp4': 'mov', '.mov': 'mov', '.m4v': 'mov', '.mkv': 'matroska', '.webm': 'matroska' }
const GOOD_OPS = ['inspect', 'scenes', 'silence', 'trim pauses', 'thumbnail', 'audio', 'vertical', 'captions', 'caption vertical']
const usage = 'Use footage inspect, scenes, silence, trim pauses, thumbnail, audio or vertical, followed by a filename from your Videos folder. For speech, try footage captions hi "my clip.mp4" or footage caption vertical hi "my clip.mp4".'
const messages = {
  'trim pauses': 'Exported a copy with leading and trailing silence trimmed. Interior pauses and the source were left alone.',
  thumbnail: 'Saved a JPEG thumbnail at the midpoint.',
  audio: 'Exported the first audio track as WAV.',
  vertical: 'Exported a 9:16 MP4, with padding so the complete frame stays visible.',
}
const validName = (name) => typeof name === 'string' && name.length <= 180 &&
  /^[^.]([^\\/:*?"<>|\x00-\x1f])*$/u.test(name) && !/[\\/:*?"<>|\x00-\x1f]/u.test(name) &&
  Object.hasOwn(formats, extname(name).toLowerCase()) && !/^(?:CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:[ .]|$)/i.test(name)
const verticalFilter = 'scale=720:1280:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=720:1280:(ow-iw)/2:(oh-ih)/2,setsar=1'
const captionFont = process.platform === 'win32' ? 'Nirmala UI' : 'Noto Sans Devanagari'
const captionsOp = (op) => op === 'captions' || op === 'caption vertical'
const sec = (n) => Number(n.toFixed(3))
const bound = (n, length) => sec(Math.min(length, Math.max(0, n)))

export function footageIntent(input) {
  const text = input.trim().replace(/^(?:hey\s+)?jarvis[, :]\s*/i, '')
  if (!/^footage\b/i.test(text)) return null
  const caption = text.match(/^footage\s+(caption vertical|captions)\s+(hi|en|auto)\s+(.+)$/i)
  if (caption) return {op:caption[1].toLowerCase(),language:caption[2].toLowerCase(),name:caption[3].replace(/^"(.*)"$/, '$1')}
  const m = text.match(/^footage\s+(inspect|scenes|silence|trim pauses|thumbnail|audio|vertical)\s+(.+)$/i)
  return m ? {op:m[1].toLowerCase(),name:m[2].replace(/^"(.*)"$/, '$1')} : {op:'help'}
}

export function footageMarkers(log, duration) {
  const matchTimes = (re) => Array.from(log.matchAll(re), (m) => Number(m[1]))
    .filter(Number.isFinite)
  const scenes = [...new Set(matchTimes(/^\[scdet @ [^\]]+\][^\r\n]*\blavfi\.scd\.time:\s*(-?[\d.]+)/gm)
    .filter((n) => n > 0 && n < duration).map(sec))].slice(0, 150)
  const silence = []
  let start
  for (const m of log.matchAll(/^\[silencedetect @ [^\]]+\]\s+silence_(start|end):\s*(-?[\d.]+)/gm)) {
    const value = Number(m[2])
    if (!Number.isFinite(value)) continue
    if (m[1] === 'start') start = bound(value, duration)
    else if (start != null) {
      const end = bound(value, duration)
      if (end > start) silence.push([start, end])
      start = undefined
    }
    if (silence.length >= 150) break
  }
  if (start != null && start < duration && silence.length < 150) silence.push([start, sec(duration)])
  return {scenes, silence}
}

export function createFootageTools({ root = join(homedir(), 'Videos'), model = join(homedir(),'JARVIS','models','whisper.bin'), command = run } = {}) {
  let busy = false
  return async ({op, name, language}, signal = new AbortController().signal) => {
    if (!GOOD_OPS.includes(op) || !validName(name) || (captionsOp(op) && !['hi','en','auto'].includes(language))) return {answer:usage}
    if (busy) return {answer:'A footage job is already running. Wait for it to finish.'}
    busy = true
    let outDir, complete = false
    try {
      signal.throwIfAborted()
      const folder = await realpath(root)
      const file = join(folder, name)
      let info
      try { info = await lstat(file) } catch { return {answer:'That video was not found in your Videos folder.'} }
      if (!info.isFile() || info.nlink !== 1 || info.size < 1 || info.size > 500 * 1024 * 1024) {
        return {answer:'Use an ordinary video file under 500 MB, not a link.'}
      }
      const format = formats[extname(name).toLowerCase()]
      const input = ['-protocol_whitelist','file','-f',format,...(format === 'mov' ? ['-enable_drefs','0'] : []),'-i',file]
      const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
        /^(path|pathext|systemroot|windir|home|temp|tmp|localappdata)$/i.test(key)))
      const invoke = (bin,args,{timeout=95000,cwd}={}) => command(bin,args,{env,signal,shell:false,windowsHide:true,timeout,cwd,maxBuffer:1024*1024})
      const ff = (before,after,options) => invoke('ffmpeg', ['-hide_banner','-nostdin','-n','-nostats',...before,...input,...after],options)
      const {stdout} = await invoke('ffprobe', ['-v','error',...input,'-show_entries',
        'format=duration:stream=codec_type,codec_name,width,height:stream_disposition=attached_pic','-of','json'])
      const metadata = JSON.parse(stdout)
      const duration = Number(metadata.format?.duration)
      const video = metadata.streams?.find((s) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1)
      const audio = metadata.streams?.find((s) => s.codec_type === 'audio')
      if (!video || !Number.isFinite(duration) || duration < 0.1 || !Number.isInteger(video.width) ||
          !Number.isInteger(video.height) || video.width < 1 || video.height < 1) return {answer:'Could not verify a video stream and duration.'}
      if (op === 'inspect') return {answer:`${name}: ${sec(duration)}s · ${video.width}×${video.height} · ${video.codec_name ?? 'video'} · ${audio?.codec_name ?? 'no audio'}.`}
      if (duration > MAX_SECONDS || video.width * video.height > 4096 * 2160) {
        return {answer:'Use a clip up to 3 minutes and 8.85 megapixels per frame. Try an existing trim first.'}
      }
      if ((['silence','trim pauses','audio'].includes(op) || captionsOp(op)) && !audio) return {answer:'This video has no audio track.'}
      let range
      let report
      if (['scenes','silence','trim pauses'].includes(op)) {
        const detect = op === 'scenes'
          ? ['-map','0:V:0','-an','-vf','scale=320:-2,scdet=t=10']
          : ['-map','0:a:0','-vn','-af','silencedetect=n=-35dB:d=0.5']
        const {stderr} = await ff(['-loglevel','info'], [...detect,'-sn','-dn','-t',String(duration),'-f','null','-'])
        const {scenes,silence} = footageMarkers(stderr, duration)
        if (op === 'trim pauses') {
          const lead = silence[0]?.[0] < 0.08 ? silence[0][1] : 0
          const tail = silence.at(-1)?.[1] >= duration - 0.08 ? silence.at(-1)[0] : duration
          if (tail - lead < 0.3) return {answer:'No usable non-silent interval was detected. Nothing was changed.'}
          if (lead === 0 && tail === duration) return {answer:'No leading or trailing silence met the threshold. Nothing was changed.'}
          range = [Math.max(0, lead - 0.15), Math.min(duration, tail + 0.15)]
        } else {
          report = {source:name,durationSeconds:sec(duration),kind:op,
            ...(op === 'scenes' ? {cutsSeconds:scenes} : {silenceSeconds:silence})}
        }
      }
      signal.throwIfAborted()
      outDir = await mkdtemp(join(folder,'JARVIS-footage-'))
      if (report) {
        const output = join(outDir,op+'.json')
        await writeFile(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'})
        signal.throwIfAborted()
        complete = true
        const values = report.cutsSeconds ?? report.silenceSeconds
        return {answer:`${values.length} detected ${op === 'scenes' ? 'scene change(s)' : 'quiet interval(s)'} (heuristic, up to 150). ${values.slice(0,8).map((value) => Array.isArray(value) ? value.join('–')+'s' : value+'s').join(', ')}\nReport: ${output}`}
      }
      let captions
      if (captionsOp(op)) {
        const {stderr} = await ff(['-loglevel','info'],['-map','0:a:0','-vn','-sn','-dn','-t',String(duration),
          '-af','silencedetect=n=-45dB:d=0.2','-f','null','-'])
        const quiet = footageMarkers(stderr,duration).silence
        if (quiet.some(([from,to]) => from <= 0.07 && to >= duration - 0.07)) {
          return {answer:'The audio track is silent. No captions were created.'}
        }
        captions = await buildSubtitleDraft({folder:outDir,model,duration,language,invoke,ff,signal})
        if (captions.error) return {answer:captions.error}
        signal.throwIfAborted()
        if (op === 'captions') {
          complete = true
          return {answer:`Drafted ${captions.count} timed caption(s) on this computer. Review before posting.\nSaved: ${captions.output}`}
        }
      }
      const output = join(outDir, op === 'caption vertical' ? 'captioned-vertical.mp4' : op === 'thumbnail' ? 'thumbnail.jpg' : op === 'audio' ? 'audio.wav' : op === 'vertical' ? 'vertical.mp4' : 'trimmed.mp4')
      const clean = ['-sn','-dn','-map_metadata','-1','-map_chapters','-1']
      const videoCodec = ['-c:v','libx264','-preset','veryfast','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart']
      const timing = op === 'thumbnail' ? ['-ss',String(sec(duration/2))] : []
      const filter = op === 'caption vertical'
        ? verticalFilter + `,subtitles=filename=captions.srt:force_style='FontName=${captionFont},FontSize=17,Outline=2,MarginV=38'`
        : op === 'vertical' ? verticalFilter : 'pad=ceil(iw/2)*2:ceil(ih/2)*2'
      const encode = op === 'thumbnail'
        ? ['-map','0:V:0','-an','-frames:v','1','-vf','scale=640:-2','-q:v','3']
        : op === 'audio' ? ['-map','0:a:0','-vn','-c:a','pcm_s16le','-ac','2','-ar','48000']
        : ['-map','0:V:0','-map','0:a:0?','-vf',filter,...videoCodec]
      const limit = range ? ['-ss',String(sec(range[0])),'-t',String(sec(range[1]-range[0]))] : timing
      await ff(['-loglevel','error'], [...limit,...encode,...clean,'-fs','250000000',output],
        op === 'caption vertical' ? {cwd:outDir,timeout:180000} : undefined)
      signal.throwIfAborted()
      const size = (await lstat(output)).size
      if (size <= 0 || size >= 245000000) throw new Error('Empty or size-limited export')
      if (op === 'vertical' || op === 'trim pauses' || op === 'caption vertical') {
        const result = await invoke('ffprobe',['-v','error','-protocol_whitelist','file','-f','mov','-enable_drefs','0',
          '-i',output,'-show_entries','format=duration','-of','csv=p=0'])
        const actual = Number(result.stdout)
        const expected = range ? range[1] - range[0] : duration
        if (!Number.isFinite(actual) || actual <= 0 || Math.abs(actual - expected) > 0.5) throw new Error('Incomplete export')
      }
      signal.throwIfAborted()
      complete = true
      if (captions) return {answer:`Made a 9:16 copy with ${captions.count} caption(s) burned in. Review the transcription before posting.\nSaved: ${output}\nEditable captions: ${captions.output}`}
      return {answer:messages[op]+'\nSaved: '+output}
    } catch (error) {
      if (signal.aborted) throw error
      if (op === 'caption vertical' && String(error.stderr).includes('subtitles')) {
        return {answer:'The captioned export failed. Check that your FFmpeg includes the libass subtitles filter, or use footage captions to save an SRT only.'}
      }
      return {answer:error.code === 'ENOENT' ? 'Install FFmpeg with ffprobe on PATH and restart JARVIS.' : 'The footage job did not finish. No output was kept.'}
    } finally {
      if (outDir && !complete) await rm(outDir,{recursive:true,force:true}).catch(()=>{})
      busy = false
    }
  }
}
