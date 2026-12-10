import { spawn } from 'node:child_process'
import { mkdtemp, realpath, rm, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, extname, join } from 'node:path'

const formats = new Map([['.mp4', 'mov'], ['.mov', 'mov'], ['.m4v', 'mov'], ['.mkv', 'matroska'], ['.webm', 'matroska']])
export function videoCommand(text) {
  const m = /^trim video (.+) from (\d{1,5}(?:\.\d{1,3})?) to (\d{1,5}(?:\.\d{1,3})?)$/i.exec(text)
  if (!m) return null
  const name = m[1].replace(/^"(.*)"$/, '$1')
  if (!validName(name)) return null
  const start = Number(m[2])
  const duration = Number(m[3]) - start
  if (duration <= 0 || duration > 120) return null
  return { op: 'trim', name, start, duration }
}
function validName(name) {
  return typeof name === 'string' && name.length <= 180 &&
    !/[\\/:*?"<>|\x00-\x1f]/.test(name) && !name.startsWith('.') &&
    formats.has(extname(name).toLowerCase())
}

export async function trimVideo(command, signal, { root = join(homedir(), 'Videos'), startProcess = spawn } = {}) {
  const { name, start, duration } = command
  if (!validName(name) || !Number.isFinite(start) || start < 0 || start > 100000 ||
      !Number.isFinite(duration) || duration <= 0 || duration > 120) return { ok: false, code: 'input' }
  signal.throwIfAborted()
  let source
  let base
  try {
    base = await realpath(root)
    source = await realpath(join(base, name))
    if (source !== join(base, basename(source)) || basename(source).toLowerCase() !== name.toLowerCase() ||
        !(await stat(source)).isFile()) return { ok: false, code: 'video-file' }
  } catch {
    return { ok: false, code: 'video-file' }
  }

  const dir = await mkdtemp(join(base, 'JARVIS-edit-'))
  const output = join(dir, 'trimmed.mp4')
  let done = false
  try {
    await new Promise((resolve, reject) => {
      const format = formats.get(extname(name).toLowerCase())
      const args = [
        '-hide_banner', '-loglevel', 'error', '-nostdin', '-n',
        '-protocol_whitelist', 'file', '-f', format,
        ...(format === 'mov' ? ['-enable_drefs', '0'] : []),
        '-ss', String(start), '-i', source, '-t', String(duration),
        '-map', '0:v:0', '-map', '0:a:0?', '-sn', '-dn', '-map_metadata', '-1',
        '-c:v', 'libx264', '-preset', 'veryfast', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-movflags', '+faststart', output,
      ]
      const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
        /^(path|pathext|systemroot|windir|home|temp|tmp|localappdata)$/i.test(name)))
      const processHandle = startProcess('ffmpeg', args, {
        shell: false, windowsHide: true, env, stdio: 'ignore',
        signal: AbortSignal.any([signal, AbortSignal.timeout(95_000)]),
      })
      processHandle.once('error', reject)
      processHandle.once('close', (code) => code === 0 ? resolve() : reject(new Error('FFmpeg failed')))
    })
    signal.throwIfAborted()
    done = (await stat(output)).size > 0
    return done ? { ok: true, path: output } : { ok: false, code: 'video-error' }
  } catch (error) {
    if (signal.aborted) throw error
    return { ok: false, code: error.code === 'ENOENT' ? 'ffmpeg' : 'video-error' }
  } finally {
    if (!done) await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}
