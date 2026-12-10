import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtemp, readdir, realpath, readFile, rm, writeFile, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { trimVideo, videoCommand } from '../bridge/local-video.mjs'

test('video trim accepts a local filename and bounded time range only', () => {
  assert.deepEqual(videoCommand('trim video "my clip.mp4" from 4 to 19'), { op:'trim', name:'my clip.mp4', start:4, duration:15 })
  for (const input of ['trim video ../secret.mp4 from 0 to 2', 'trim video http://test/clip.mp4 from 0 to 2', 'trim video x.mp4 from 0 to 121', 'trim video x.mp4 from 4 to 1']) {
    assert.equal(videoCommand(input), null)
  }
})

test('uses fixed FFmpeg args without a shell, saves a copy, and cleans failed output', async () => {
  const root = await mkdtemp(join(tmpdir(), 'jarvis-test-video-'))
  try {
    const source = join(root, 'source.mp4')
    await writeFile(source, 'original')
    const canonicalSource = await realpath(source)
    const command = videoCommand('trim video source.mp4 from 1 to 3')
    const output = await trimVideo(command, new AbortController().signal, { root, startProcess(exe, args, opts) {
      assert.equal(exe, 'ffmpeg')
      assert.equal(opts.shell, false)
      assert.equal(args[args.indexOf('-i') + 1], canonicalSource)
      assert.notEqual(args.at(-1), source)
      const proc = new EventEmitter()
      void writeFile(args.at(-1), 'edited').then(() => proc.emit('close', 0))
      return proc
    } })
    assert.equal(output.ok, true)
    assert.equal(await readFile(source, 'utf8'), 'original')
    assert.equal(await readFile(output.path, 'utf8'), 'edited')
    const before = await readdir(root)
    const fail = await trimVideo(command, new AbortController().signal, { root, startProcess() {
      const proc = new EventEmitter()
      queueMicrotask(() => proc.emit('error', Object.assign(new Error('mock missing'), { code:'ENOENT' })))
      return proc
    } })
    assert.deepEqual(fail, { ok:false, code:'ffmpeg' })
    assert.deepEqual(await readdir(root), before)
  } finally { await rm(root, { recursive:true, force:true }) }
})

test('video command rejects a source symlink to a different location', { skip: process.platform === 'win32' }, async () => {
  const root = await mkdtemp(join(tmpdir(), 'jarvis-test-link-'))
  try {
    await symlink('/etc/hosts', join(root, 'source.mp4'))
    const cmd = videoCommand('trim video source.mp4 from 0 to 1')
    const result = await trimVideo(cmd, new AbortController().signal, { root, startProcess: () => assert.fail('Unexpected FFmpeg call') })
    assert.deepEqual(result, { ok:false, code:'video-file' })
  } finally { await rm(root, { recursive:true, force:true }) }
})
