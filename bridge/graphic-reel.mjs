import { mkdtemp, realpath, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { runMedia } from './montage.mjs'

const width = 720
const height = 1280
const beat = 3
const palette = [
  ['F7B353', '312419'], ['FFB18B', '3B2427'], ['85E6C5', '203D31'],
  ['FFB1D5', '422245'], ['FFE9A0', '3D3A1C'],
]
const segment = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
const chars = value => [...segment.segment(value)].map(p => p.segment)

function layout(value) {
  if (typeof value !== 'string' || value.length > 500) throw new Error('Each reel scene needs short, plain text.')
  // ASS interprets braces and backslashes; user/model text may not produce either.
  const safe = value.replace(/[{}\\\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/gu, ' ').trim()
  if (!safe || chars(safe).length > 84) throw new Error('Each reel scene must contain 1–84 visible characters.')
  const lines = []
  let line = ''
  for (const word of safe.split(' ')) {
    const letters = chars(word)
    if (letters.length > 22) {
      if (line) lines.push(line)
      while (letters.length > 22) lines.push(letters.splice(0, 22).join(''))
      line = letters.join('')
    } else if (line && chars(line + ' ' + word).length > 22) {
      lines.push(line)
      line = word
    } else line = line ? line + ' ' + word : word
  }
  if (line) lines.push(line)
  return lines.join('\\N')
}

const timecode = seconds => '0:00:' + String(seconds).padStart(2, '0') + '.00'
const rect = (w, h) => 'm 0 0 l ' + w + ' 0 ' + w + ' ' + h + ' 0 ' + h
const diamond = 'm 80 0 l 160 80 80 160 0 80'

function graphics(scenes) {
  const events = []
  for (const [i, words] of scenes.entries()) {
    const [accent, tint] = palette[i]
    const t = timecode(i * beat)
    const end = timecode((i + 1) * beat)
    const cue = (layer, style, text) => events.push(`Dialogue: ${layer},${t},${end},${style},,0,0,0,,${text}`)
    const shape = (layer, color, opts, path) => cue(layer, 'Vector', '{\\an7\\bord0\\shad0\\1c&H' + color + '&' + opts + '\\p1}' + path + '{\\p0}')
    shape(0, tint, '\\pos(0,0)', rect(width, height))
    shape(1, '1C1516', '\\pos(41,152)', rect(638, 915))
    shape(2, accent, '\\move(-110,175,70,175,0,550)', rect(83, 9))
    shape(2, accent, '\\move(610,872,445,826,0,2600)\\alpha&H97&\\frz18', diamond)
    for (let j = 0; j < scenes.length; j++) {
      shape(2, j <= i ? accent : tint, `\\pos(${70 + j * 65},1004)`, rect(52, 6))
    }
    cue(3, 'Label', '{\\an7\\pos(70,218)\\fad(160,210)\\1c&H' + accent + '&}0' + (i + 1) + ' / 0' + scenes.length)
    const estimatedWide = Math.max(...words.split('\\N').map(line => chars(line).reduce((sum, char) =>
      sum + (/^[A-Za-z0-9]$/.test(char) ? (/[MW]/.test(char) ? 1 : 0.68) : char === ' ' ? 0.35 : 1), 0)))
    const size = Math.max(24, Math.min(48, Math.floor(530 / estimatedWide)))
    cue(4, 'Title', '{\\fs' + size + '\\an5\\move(360,665,360,605,0,350)\\fad(190,180)}' + words)
  }
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Vector,Arial,40,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
Style: Label,Arial,29,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,2,0,1,0,0,7,0,0,0,1
Style: Title,Arial,48,&H00F9F7F8,&H00FFFFFF,&H00121012,&H00121012,-1,0,0,0,100,100,1,0,1,1,0,5,16,16,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${events.join('\n')}
`
}

export async function renderGraphicReel({ scenes, root, signal }) {
  signal?.throwIfAborted()
  if (!Array.isArray(scenes) || scenes.length < 3 || scenes.length > 5) throw new Error('Provide 3–5 short reel scenes.')
  const lines = scenes.map(layout)
  const folder = await mkdtemp(join(await realpath(root), 'JARVIS-reel-'))
  try {
    await writeFile(join(folder, 'graphics.ass'), graphics(lines), { flag: 'wx' })
    const duration = String(beat * lines.length)
    await runMedia('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-n',
      '-f', 'lavfi', '-i', `color=c=0x121015:s=${width}x${height}:r=30:d=${duration}`,
      '-vf', 'ass=graphics.ass', '-filter_threads', '2', '-t', duration,
      '-an', '-c:v', 'libx264', '-threads', '2', '-preset', 'veryfast', '-crf', '21',
      '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'reel.mp4'], { cwd: folder, signal, timeout: 120_000 })
    const output = join(folder, 'reel.mp4')
    if (!(await stat(output)).size) throw new Error('The rendered reel was empty.')
    signal?.throwIfAborted()
    return { output }
  } catch (err) {
    await rm(folder, { recursive: true, force: true }).catch(() => {})
    throw err
  }
}
