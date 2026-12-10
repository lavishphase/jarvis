import assert from 'node:assert/strict'
import { EventEmitter, once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { attachCloudChat, cloudMode, launchLocalApp, loadCloudKeys, localApp, makeCloudReply } from '../bridge/cloud-chat.mjs'

const both = { GEMINI_API_KEY: 'fake-gemini', GROQ_API_KEY: 'fake-groq' }
const msg = [{ role: 'user', content: 'Say hello' }]
const signal = () => new AbortController().signal
const data = (choice) => 'data: ' + JSON.stringify({ choices: [choice] }) + '\r\n\r\n'
const stream = (...parts) => new Response(new ReadableStream({
  start(controller) {
    for (const part of parts) controller.enqueue(new TextEncoder().encode(part))
    controller.close()
  },
}), { headers: { 'Content-Type': 'text/event-stream' } })

test('Gemini streams split events and keeps the key in the request header', async () => {
  const output = []
  const line = data({ delta: { content: 'Hello' } })
  const reply = makeCloudReply({ env: both, request: async (url, req) => {
    assert.match(url, /generativelanguage.googleapis.com/)
    assert.equal(req.headers.Authorization, 'Bearer fake-gemini')
    assert.equal(req.redirect, 'error')
    assert.equal(JSON.parse(req.body).model, 'gemini-4-hydrogen')
    assert.ok(!req.body.includes('fake-gemini'))
    return stream(line.slice(0, 19), line.slice(19), data({ delta: { content: ' there.' }, finish_reason: 'stop' }), 'data: [DONE]\n\n')
  } })
  assert.deepEqual(await reply(msg, signal(), (d) => output.push(d)), { provider: 'Gemini', answer: 'Hello there.' })
  assert.deepEqual(output, ['Hello', ' there.'])
})

test('falls back to Groq after Gemini rate-limits and uses only the Groq key', async () => {
  const seen = []
  const reply = makeCloudReply({ env: both, request: async (url, req) => {
    seen.push(url)
    if (seen.length === 1) return new Response('mock rate limit', { status: 429 })
    assert.equal(req.headers.Authorization, 'Bearer fake-groq')
    assert.equal(JSON.parse(req.body).model, 'openai/gpt-oss-20b')
    return stream(data({ delta: { content: 'Groq reply' }, finish_reason: 'stop' }), 'data: [DONE]\n\n')
  } })
  assert.deepEqual(await reply(msg, signal()), { provider: 'Groq', answer: 'Groq reply' })
  assert.equal(seen.length, 2)
  assert.match(seen[1], /api.groq.com/)
})

test('does not retry a refusal or duplicate a partially displayed turn', async () => {
  for (const response of [
    () => stream(data({ finish_reason: 'content_filter' })),
    () => stream(data({ delta: { content: 'Already shown' } })),
  ]) {
    let calls = 0
    const reply = makeCloudReply({ env: both, request: async () => { calls++; return response() } })
    await assert.rejects(reply(msg, signal()))
    assert.equal(calls, 1)
  }
})

test('aborting a request does not send it to Groq', async () => {
  const stop = new AbortController()
  let calls = 0
  const reply = makeCloudReply({ env: both, request: async () => { calls++; stop.abort(); throw new Error('aborted') } })
  await assert.rejects(reply(msg, stop.signal), { name: 'AbortError' })
  assert.equal(calls, 1)
})

test('settings file is local, preserves shell precedence, and cannot add permission flags', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'jarvis-env-'))
  try {
    const path = join(dir, '.env.local')
    await writeFile(path, 'GEMINI_API_KEY=file-value\nGROQ_API_KEY="fallback"\nJARVIS_ALLOW_WRITES=1\n')
    const env = { GEMINI_API_KEY: 'shell-value' }
    loadCloudKeys(path, env)
    assert.deepEqual(env, { GEMINI_API_KEY: 'shell-value', GROQ_API_KEY: 'fallback' })
    assert.equal(cloudMode(env), true)
    assert.equal(cloudMode({ ...env, JARVIS_BACKEND: 'claude' }), false)
    assert.equal(cloudMode({ JARVIS_BACKEND: 'cloud' }), true)
    await assert.rejects(makeCloudReply({ env: {} })(msg, signal()), /No AI key/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test('desktop apps use an allowlist, no shell or command arguments, and no provider keys', async () => {
  assert.equal(localApp('open notepad.'), 'text editor')
  for (const input of ['open notepad & echo nope', 'run powershell', 'open notepad C:/file']) assert.equal(localApp(input), undefined)
  await launchLocalApp('file explorer', {
    platform: 'win32', env: { SystemRoot: 'D:\\Win', GEMINI_API_KEY: 'secret' },
    start(exe, args, options) {
      assert.equal(exe, 'D:\\Win\\explorer.exe')
      assert.deepEqual(args, [])
      assert.equal(options.shell, false)
      assert.equal(options.env.GEMINI_API_KEY, undefined)
      const child = new EventEmitter()
      child.unref = () => {}
      queueMicrotask(() => child.emit('spawn'))
      return child
    },
  })
  await assert.rejects(launchLocalApp('constructor'))
})

function fakeSocket() {
  const socket = new EventEmitter()
  socket.OPEN = socket.readyState = 1
  socket.send = (payload) => socket.emit('frame', JSON.parse(payload))
  const ask = (id, text) => socket.emit('message', JSON.stringify({ type: 'ask', id, text }))
  return { socket, ask }
}

test('HUD receives correlated text and done; history stays per connection', async () => {
  const { socket, ask } = fakeSocket()
  const frames = []
  socket.on('frame', (frame) => frames.push(frame))
  const histories = []
  attachCloudChat(socket, { reply: async (messages, _signal, delta) => {
    histories.push(messages)
    delta('Answer.')
    return { answer: 'Answer.' }
  } })
  ask('first', 'Hello')
  await new Promise(setImmediate)
  ask('second', 'Again')
  await new Promise(setImmediate)
  assert.deepEqual(frames.map(({ type, ask }) => [type, ask]), [
    ['text', 'first'], ['done', 'first'], ['text', 'second'], ['done', 'second'],
  ])
  assert.deepEqual(histories[1].map(({ content }) => content), ['Hello', 'Answer.', 'Again'])
})

test('direct app commands stay local and are opt-in', async () => {
  for (const allowApps of [false, true]) {
    const { socket, ask } = fakeSocket()
    const launched = []
    attachCloudChat(socket, {
      allowApps, launch: async (app) => launched.push(app),
      reply: () => assert.fail('App commands must not be sent to a provider.'),
    })
    const wait = once(socket, 'frame')
    ask('command', 'open calculator')
    const [frame] = await wait
    assert.equal(frame.ask, 'command')
    assert.equal(launched.length, Number(allowApps))
  }
})

test('an interrupted turn cannot deliver late text or contaminate the next turn', async () => {
  const { socket, ask } = fakeSocket()
  let release
  const frames = []
  socket.on('frame', (frame) => frames.push(frame))
  attachCloudChat(socket, { reply: async (messages, signal, delta) => {
    if (messages[0].content === 'old') {
      await new Promise((resolve) => { release = resolve })
      assert.equal(signal.aborted, true)
      delta('stale')
      return { answer: 'stale' }
    }
    assert.deepEqual(messages.map(({ content }) => content), ['new'])
    delta('fresh')
    return { answer: 'fresh' }
  } })
  ask('old', 'old')
  socket.emit('message', '{"type":"interrupt"}')
  ask('new', 'new')
  release()
  await new Promise(setImmediate)
  assert.deepEqual(frames.map((frame) => frame.ask), ['new', 'new'])
})

test('footage commands stay in the opt-in desktop workflow and do not reach a model', async () => {
  for (const enabled of [false, true]) {
    const {socket,ask} = fakeSocket()
    const frames = []
    socket.on('frame',(frame) => { if (frame.type === 'done') frames.push(frame) })
    attachCloudChat(socket, {
      reply: async () => assert.fail('Footage should not reach a model'),
      footageTools: enabled ? async (intent) => {
        assert.deepEqual(intent,{op:'silence',name:'example.mp4'})
        return {answer:'Quiet interval report'}
      } : undefined,
    })
    const received = once(socket,'frame')
    ask('footage-test','footage silence "example.mp4"')
    await received
    await new Promise((resolve) => queueMicrotask(resolve))
    assert.match(frames[0].text,enabled ? /Quiet interval report/ : /Start-JARVIS-Desktop/)
  }
})

test('document requests and results are not sent to cloud providers or retained in model history', async () => {
  for (const enabled of [false, true]) {
    const {socket,ask} = fakeSocket()
    const results = []
    const calls = []
    socket.on('frame', frame => results.push(frame))
    attachCloudChat(socket, {
      reply: async (messages) => {
        calls.push(messages.map(m => m.content))
        return {answer:'Hello', provider:'test'}
      },
      localDocuments: enabled ? async (request) => {
        assert.deepEqual(request, {op:'preview',name:'private.md'})
        return {answer:'Preview ready',panel:{title:'LOCAL',html:'private contents'}}
      } : undefined,
    })
    ask('doc','docs preview "private.md"')
    await new Promise(setImmediate)
    assert.equal(results.some(f => f.type === 'panel'), enabled)
    assert.match(results.find(f => f.type === 'done').text, enabled ? /Preview ready/ : /Desktop/)
    assert.deepEqual(calls, [])
    ask('ordinary','Hi there')
    await new Promise(setImmediate)
    assert.deepEqual(calls, [['Hi there']])
  }
})

test('system hardware details route only to the authorized private HUD', async () => {
  for (const enabled of [false,true]) {
    const {socket,ask} = fakeSocket()
    const frames = []
    socket.on('frame',frame => frames.push(frame))
    attachCloudChat(socket,{reply:() => assert.fail('System status should not reach a provider'),
      systemStatus:enabled ? async () => ({answer:'Snapshot ready',panel:{title:'CPU',html:'Stats'}}) : undefined})
    ask('status','PC ka status')
    await new Promise(setImmediate)
    assert.equal(frames.some(frame => frame.type === 'panel'),enabled)
    assert.match(frames.find(frame => frame.type === 'done').text,enabled ? /Snapshot/ : /Desktop/)
  }
})
