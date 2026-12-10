import assert from 'node:assert/strict'
import test from 'node:test'
import { makeOllamaReply } from '../bridge/local-ollama.mjs'

const history = [{ role: 'user', content: 'Namaste' }]
const make = (request, options = {}) => makeOllamaReply({ model: 'gemma3:1b', request, ...options })
const ndjson = (...events) => events.map(x => JSON.stringify(x)).join('\n')
const stream = (chunks) => new Response(new ReadableStream({
  start(controller) {
    for (const chunk of chunks) controller.enqueue(chunk)
    controller.close()
  },
}))

test('uses fixed local-only endpoint and streams fragmented UTF-8 NDJSON', async () => {
  const bytes = new TextEncoder().encode(ndjson({ message: { thinking: 'private reasoning' }, done: false },
    { message: { content: 'नमस्ते' }, done: false }, { message: { content: ' दोस्त!' }, done: true }))
  const deltas = []
  const reply = make(async (url, opts) => {
    assert.equal(url, 'http://127.0.0.1:11434/api/chat')
    assert.equal(opts.method, 'POST')
    assert.equal(opts.redirect, 'error')
    assert.deepEqual(opts.headers, { 'Content-Type': 'application/json' })
    const body = JSON.parse(opts.body)
    assert.equal(body.model, 'gemma3:1b')
    assert.equal(body.stream, true)
    assert.equal(body.messages[0].role, 'system')
    assert.match(body.messages[0].content, /do not have tools/)
    assert.deepEqual(body.messages.slice(1), history)
    return stream([...bytes].map((b) => Uint8Array.of(b)))
  })
  assert.deepEqual(await reply(history, undefined, x => deltas.push(x)), { provider: 'Ollama', answer: 'नमस्ते दोस्त!' })
  assert.deepEqual(deltas, ['नमस्ते', ' दोस्त!'])
})

test('rejects missing and cloud model identifiers before making any request', async () => {
  for (const model of [undefined, '', 'gpt-oss:120b-cloud', 'gemini-cloud', 'ollama.com/library/model', 'http://myhost:model']) {
    await assert.rejects(make(() => assert.fail('unexpected network request'), { model })(history), /JARVIS_OLLAMA_MODEL/)
  }
})

test('handles model not installed, server error, invalid data and premature EOF', async () => {
  const scenarios = [
    [new Response('sensitive server error', { status: 404 }), /model not found/],
    [new Response('sensitive server error', { status: 500 }), /HTTP 500/],
    [new Response(ndjson({ error: 'sensitive stream error' })), /stream error/],
    [new Response('invalid payload'), /malformed stream/],
    [new Response(ndjson({ message: { content: 'partial' } })), /before completing/],
    [new Response(ndjson({ done: true })), /no|did not return a visible answer/],
    [new Response('x'.repeat(262_145)), /oversized stream event/],
  ]
  for (const [response, pattern] of scenarios) await assert.rejects(make(async () => response)(history), pattern)
})

test('bounds answer size and stops after a done signal', async () => {
  const chunks = []
  const reply = make(async () => new Response(ndjson({ message: { content: 'x'.repeat(17_000) } })))
  assert.equal((await reply(history, undefined, text => chunks.push(text))).answer.length, 16_000)
  assert.equal(chunks.join('').length, 16_000)
  const complete = make(async () => new Response(ndjson({ message: { content: 'ok' }, done: true }, { error: 'must ignore' })))
  assert.equal((await complete(history)).answer, 'ok')
})

test('honors cancellation and presents a readable deadline error', async () => {
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(make(() => assert.fail('must not start when canceled'))(history, controller.signal), { name: 'AbortError' })
  const halted = make((_url, { signal }) => new Promise((resolve, reject) => {
    const tick = setTimeout(() => resolve(new Response('unexpected')), 1_000)
    signal.addEventListener('abort', () => { clearTimeout(tick); reject(signal.reason) }, { once: true })
  }), { timeoutMs: 5 })
  await assert.rejects(halted(history), /timed out/)
})
