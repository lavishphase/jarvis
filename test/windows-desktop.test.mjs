import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import test from 'node:test'
import { attachCloudChat } from '../bridge/cloud-chat.mjs'
import { createDesktopControl, desktopAuthorized, desktopCommand, runWindowsDesktop } from '../bridge/windows-desktop.mjs'

const signal = () => new AbortController().signal
const titles = [{ handle: '271', pid: 20, title: '<img src=x onerror=run()>Inbox' }]
test('explicit input is parsed as typed text or a bounded desktop operation', () => {
  assert.deepEqual(desktopCommand('Desktop type Hi {ENTER} +^'), { op: 'type', text: 'Hi {ENTER} +^' })
  assert.deepEqual(desktopCommand('desktop double click 120 80.'), { op: 'mouse', action: 'double-click', x: 120, y: 80 })
  assert.deepEqual(desktopCommand('desktop press ctrl+shift+tab'), { op: 'press', keys: [17,16,9] })
  assert.deepEqual(desktopCommand('desktop scroll down'), { op: 'scroll', amount: -3 })
  for (const text of ['desktop run whoami', 'desktop click -1 20', 'desktop press win+r']) {
    assert.deepEqual(desktopCommand(text), { op: 'help' })
  }
  assert.equal(desktopCommand('Can you open the desktop?'), null)
})

test('desktop commands are local even when disabled or invalid', async () => {
  const socket = new EventEmitter()
  socket.OPEN = socket.readyState = 1
  const output = []
  socket.send = (data) => output.push(JSON.parse(data))
  attachCloudChat(socket, { reply: () => assert.fail('desktop command must not reach the model') })
  socket.emit('message', JSON.stringify({ type: 'ask', id: 'desk', text: 'desktop type private draft' }))
  await new Promise(setImmediate)
  assert.equal(output[0].ask, 'desk')
  assert.match(output[0].delta, /control is off/)
  assert.ok(!JSON.stringify(output).includes('private draft'))
})

test('window must be selected; titles stay in escaped panels and release clears the target', async () => {
  const ops = []
  const desk = createDesktopControl({ enabled: true, platform: 'win32', run: async (cmd) => {
    ops.push(cmd)
    return { ok: true, windows: titles }
  } })
  assert.match((await desk({ op: 'type', text: 'test' }, signal())).answer, /Select a window/)
  const result = await desk({ op: 'windows' }, signal())
  assert.match(result.panel.html, /&lt;img/)
  assert.doesNotMatch(result.answer, /Inbox/)
  await desk({ op: 'select', index: 0 }, signal())
  assert.equal((await desk({ op: 'type', text: 'Yes' }, signal())).answer, 'Text entered.')
  assert.equal(ops[1].target.handle, '271')
  await desk({ op: 'release' }, signal())
  assert.match((await desk({ op: 'focus' }, signal())).answer, /Select a window/)
})

test('stale Windows handles are discarded, not silently retargeted', async () => {
  const desk = createDesktopControl({ enabled: true, platform: 'win32', run: async ({op}) =>
    op === 'windows' ? { ok:true, windows:titles } : { ok:false, code:'stale' } })
  await desk({ op:'windows' }, signal())
  await desk({ op:'select', index:0 }, signal())
  assert.match((await desk({ op:'focus' }, signal())).answer, /closed or changed/)
  assert.match((await desk({ op:'focus' }, signal())).answer, /Select a window/)
})

test('local helper hands off Unicode JSON without blocking stdin or exposing it in arguments', async () => {
  const command = { op: 'type', text: 'नमस्ते Jarvis 🚀' }
  const result = await runWindowsDesktop(command, signal(), (_exe, args, options) => {
    assert.equal(options.shell, false)
    assert.deepEqual(options.stdio, ['ignore', 'pipe', 'pipe'])
    assert.deepEqual(JSON.parse(options.env.JARVIS_DESKTOP_REQUEST), command)
    assert.ok(!args.includes(command.text))
    assert.ok(!Object.hasOwn(options.env, 'GEMINI_API_KEY'))
    const child = new EventEmitter()
    child.stdout = new EventEmitter()
    child.stderr = new EventEmitter()
    queueMicrotask(() => {
      child.stderr.emit('data', Buffer.from('JARVIS_HELPER:compiling\nJARVIS_HELPER:ready\n'))
      child.stdout.emit('data', Buffer.from('{"ok":true}'))
      child.emit('close', 0)
    })
    return child
  })
  assert.deepEqual(result, { ok: true })
})

test('local helper reports the phase when the native process stops', async () => {
  const result = runWindowsDesktop({ op: 'check' }, signal(), () => {
    const child = new EventEmitter()
    child.stdout = new EventEmitter()
    child.stderr = new EventEmitter()
    queueMicrotask(() => {
      child.stderr.emit('data', Buffer.from('JARVIS_HELPER:compiling\n'))
      child.emit('close', 1)
    })
    return child
  })
  await assert.rejects(result, /stopped while compiling the Windows helper/)
})

test('Windows native helper compiles without touching the interactive desktop', { skip: process.platform !== 'win32' }, async () => {
  assert.deepEqual(await runWindowsDesktop({ op: 'check' }, signal()), { ok: true })
})

test('desktop session requires the matching launcher token and exact local face', () => {
  const token = 'a'.repeat(48)
  const good = { token, protocol: 'jarvis-desktop.' + token, origin: 'http://localhost:5173', loopback: true }
  assert.equal(desktopAuthorized(good), true)
  assert.equal(desktopAuthorized({ ...good, protocol: 'jarvis-desktop.' + 'b'.repeat(48) }), false)
  assert.equal(desktopAuthorized({ ...good, origin: 'http://localhost:5174' }), false)
  assert.equal(desktopAuthorized({ ...good, token: '' }), false)
  assert.equal(desktopAuthorized({ ...good, loopback: false }), false)
})
