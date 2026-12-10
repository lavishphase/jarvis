import { lstat, readFile, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { TextDecoder } from 'node:util'

const stamp = String.raw`(\d{2}:\d{2}:\d{2},\d{3})`
const timing = new RegExp('^' + stamp + ' --> ' + stamp + '$')
const millis = (stamp) => {
  const [h,m,s,ms] = stamp.split(/[:,]/).map(Number)
  return m < 60 && s < 60 ? ((h * 60 + m) * 60 + s) * 1000 + ms : NaN
}

export function decodeSubtitleUtf8(bytes) {
  // A model can end generation partway through a UTF-8 character. Preserve
  // the rest of the draft, but reject heavily damaged output.
  const decoded = new TextDecoder('utf-8').decode(bytes)
  if ((decoded.match(/\uFFFD/g) ?? []).length > 8) throw new Error('Invalid subtitle encoding')
  return decoded
}

export function normalizeSubtitleDraft(raw, seconds) {
  const body = raw.replace(/\r\n?/g,'\n').trim()
  if (!body) return null
  let prev = -1
  const cues = body.split(/\n[ \t]*\n/).map((cue, i) => {
    const [index, time, ...lines] = cue.trim().split('\n')
    const times = time?.match(timing)
    if (index !== String(i+1) || !times || !lines.length || lines.length > 8) throw new Error('Invalid SRT cue')
    const start = millis(times[1])
    const stop = millis(times[2])
    if (!Number.isFinite(start) || !Number.isFinite(stop) || start < prev || stop <= start || stop > seconds * 1000 + 750) {
      throw new Error('Invalid SRT timestamp')
    }
    prev = start
    const text = lines.map((line) => line.trim().replaceAll('<','‹').replaceAll('>','›').replaceAll('{','｛').replaceAll('}','｝')
      .replaceAll('\\','＼'))
    if (text.some((line) => !line || line.length > 300 || Array.from(line).some((c) => c.codePointAt(0) < 32))) {
      throw new Error('Invalid SRT text')
    }
    return [index, time, ...text].join('\n')
  })
  if (cues.length > 400) throw new Error('Too many cues')
  return { count: cues.length, srt: cues.join('\n\n') + '\n' }
}

export async function buildSubtitleDraft({ folder, model, duration, language, invoke, ff, signal }) {
  let modelInfo
  try { modelInfo = await lstat(model) } catch {}
  if (!modelInfo?.isFile() || modelInfo.size < 1 || modelInfo.size > 4 * 1024 ** 3) {
    return {error:'Install a multilingual whisper.cpp model at ' + model + ' (an ordinary model file, not a link).'}
  }
  const wav = join(folder,'voice.wav')
  const prefix = join(folder,'whisper-draft')
  const raw = prefix+'.srt'
  try {
    await ff(['-loglevel','error'],['-map','0:a:0','-vn','-sn','-dn','-map_metadata','-1',
      '-t',String(duration),'-ac','1','-ar','16000','-c:a','pcm_s16le',wav])
    try {
      // Whisper's length-based splitter can split a UTF-8 code point in multilingual text.
      await invoke('whisper-cli',['-m',model,'-f',wav,'-l',language,'-ng','-t','4','-osrt','-of',prefix,'-np'],{timeout:360000})
    } catch (error) {
      signal.throwIfAborted()
      return {error: error.code === 'ENOENT'
        ? 'Install whisper.cpp, add whisper-cli to PATH, then restart JARVIS.'
        : 'The local speech model did not finish. Try a shorter clip and check that the model is compatible.'}
    }
    signal.throwIfAborted()
    let info
    try { info = await lstat(raw) } catch (error) {
      if (error.code === 'ENOENT') return {error:'The local speech model returned no subtitle file. Check its version and use a clip with clear speech.'}
      throw error
    }
    if (!info.isFile() || info.nlink !== 1 || info.size > 256 * 1024) throw new Error('Unexpected subtitle file')
    const decoded = decodeSubtitleUtf8(await readFile(raw))
    const draft = normalizeSubtitleDraft(decoded,duration)
    if (!draft) return {error:'No speech captions were generated. Try a clip with clear speech or choose hi or en explicitly.'}
    const output = join(folder,'captions.srt')
    await writeFile(output,draft.srt,{flag:'wx'})
    return {output,count:draft.count}
  } finally {
    await rm(wav,{force:true}).catch(()=>{})
    await rm(raw,{force:true}).catch(()=>{})
  }
}
