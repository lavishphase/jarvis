import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { tools, execute } from '../public/toolkit.mjs'
import { attachCloudChat } from '../bridge/cloud-chat.mjs'
import { toolCommand } from '../bridge/tool-command.mjs'

test('every registered tool has a working example', () => {
  assert.ok(tools.size >= 500)
  for (const [name, t] of tools) {
    assert.match(name, /^[a-z0-9-]+$/)
    assert.ok(execute(name, t.example).length, name)
  }
})
test('representative known answers', () => {
  for (const [name, input, expected] of [
    ['combinations', '8 3', '56'],
    ['heron', '3 4 5', '6'],
    ['kinetic-energy', '4 5', '50'],
    ['ph', '1e-5', '5'],
    ['video-size-mb', '900 100 80', '10'],
    ['emi', '1200 0 12', '100'],
    ['study-daily-target', '2423 100 115', '21'],
    ['median', '5 3 2 1', '2.5'],
    ['word-count', 'नमस्ते दुनिया', '2'],
    ['convert-length', '1 mi m', '1609.344'],
    ['convert-storage', '1 GiB MiB', '1024'],
    ['contrast-ratio', '#fffFFF | 000000', '21'],
    ['crc32', '123456789', 'cbf43926'],
    ['base-convert', 'ff 16 10', '255'],
    ['add-days', '2028-02-28 | 1', '2028-02-29'],
    ['next-weekday', '2026-12-11', '2026-12-14'],
    ['chapter-markers', '65 | Intro\nEnd', '00:00:00 Intro\n00:01:05 End'],
  ])
    assert.equal(execute(name, input), expected, name)
  assert.deepEqual(JSON.parse(execute('quadratic', '1 -5 6')), [3, 2])
  for (const type of ['base64', 'hex', 'url'])
    assert.equal(execute(type + '-decode', execute(type + '-encode', 'नमस्ते 😄')), 'नमस्ते 😄')
})
test('invalid and oversized inputs fail locally', () => {
  for (const [name, input] of [
    ['gcd', '2.5 3'],
    ['convert-mass', '2 m kg'],
    ['heron', '1 1 9'],
    ['square-root', '-1'],
    ['weekday', '2026-02-29'],
    ['uppercase', 'a'.repeat(7501)],
    ['factorial', '10000000'],
    ['mean', '2x'],
    ['power', '3'],
  ])
    assert.throws(() => execute(name, input))
  assert.match(toolCommand('tool unknown'), /search/)
  assert.equal(toolCommand('open calculator'), null)
  assert.equal(toolCommand('Jarvis, hisaab karo square 12'), '144')
})
test('local tools bypass cloud and chat history', async () => {
  const s = new EventEmitter(),
    sent = [],
    calls = []
  s.readyState = s.OPEN = 1
  s.send = (m) => sent.push(JSON.parse(m))
  attachCloudChat(s, {
    reply: async (h) => {
      calls.push([...h])
      return { answer: 'ok' }
    },
  })
  for (const text of ['tool square 4', 'tool bad secret', 'hello'])
    s.emit('message', JSON.stringify({ type: 'ask', text }))
  await new Promise((r) => setImmediate(r))
  assert.equal(sent[1].text, '16')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].length, 1)
})

test('spoken multi-word tool names and Hindi number input resolve locally', () => {
  for (const [name, t] of tools) {
    assert.equal(
      toolCommand('tool chalao ' + name.replaceAll('-', ' ') + ': ' + t.example),
      toolCommand('tool ' + name + ': ' + t.example),
      name,
    )
  }
  assert.equal(toolCommand('hisaab karo square root 81'), '9')
  assert.equal(toolCommand('हिसाब करो square root ८१।'), '9')
  assert.equal(toolCommand('tool square 12'), '144')
  assert.equal(toolCommand('tool word count: I love physics'), '3')
})
