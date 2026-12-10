import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { join, basename, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { renderGraphicReel } from '../bridge/graphic-reel.mjs'
import { runMedia } from '../bridge/montage.mjs'

test('rejects empty, excessive and ASS-only scenes before writing files', async () => {
  const root = await mkdtemp(join(tmpdir(), 'jarvis-graphics-test-'))
  try {
    await assert.rejects(renderGraphicReel({ root, scenes: ['one', 'two'] }), /3–5/)
    await assert.rejects(renderGraphicReel({ root, scenes: ['one', 'x'.repeat(85), 'three'] }), /84/)
    await assert.rejects(renderGraphicReel({ root, scenes: ['one', '{}\\', 'three'] }), /visible/)
    assert.deepEqual(await readdir(root), [])
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('writes a new vertical reel with animated frames and never interprets scene ASS', async t => {
  try {
    const filters = await runMedia('ffmpeg', ['-hide_banner', '-filters'], { timeout: 10_000 })
    const encoders = await runMedia('ffmpeg', ['-hide_banner', '-encoders'], { timeout: 10_000 })
    await runMedia('ffprobe', ['-version'], { timeout: 10_000 })
    if (!/\bass\b/.test(filters) || !/\blibx264\b/.test(encoders)) {
      t.skip('FFmpeg needs libass and libx264')
      return
    }
  } catch { t.skip('FFmpeg and ffprobe are not available'); return }
  const root = await mkdtemp(join(tmpdir(), 'jarvis-graphics-test-'))
  try {
    const { output } = await renderGraphicReel({
      root, scenes: ['Try one simple change', 'This {\\pos(9,9)} stays literal', 'Save this for tomorrow'],
    })
    assert.equal(basename(output), 'reel.mp4')
    assert.equal(dirname(dirname(output)), await import('node:fs/promises').then(m => m.realpath(root)))
    const styles = await readFile(join(dirname(output), 'graphics.ass'), 'utf8')
    assert.doesNotMatch(styles, /\\pos\(9,9\)/)
    const data = JSON.parse(await runMedia('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', output], { timeout: 10_000 }))
    assert.equal(data.streams[0].width, 720)
    assert.equal(data.streams[0].height, 1280)
    assert.equal(Number(data.format.duration), 9)
    assert.equal(data.streams[0].codec_name, 'h264')
    const frame = at => runMedia('ffmpeg', ['-loglevel', 'error', '-ss', String(at), '-i', output, '-frames:v', '1', '-f', 'md5', '-'], { timeout: 10_000 })
    assert.notEqual(await frame(0.1), await frame(0.9))
    assert.notEqual(await frame(0.9), await frame(3.9))
  } finally { await rm(root, { recursive: true, force: true }) }
})
