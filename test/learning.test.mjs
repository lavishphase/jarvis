import assert from 'node:assert/strict'
import test from 'node:test'
import { EventEmitter, once } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createLearning } from '../bridge/learning.mjs'
import { createTaskWorkbench } from '../bridge/task-workbench.mjs'
import { attachCloudChat } from '../bridge/cloud-chat.mjs'

async function fixture(t, opts = {}) {
  const root = await mkdtemp(join(tmpdir(), 'jarvis-skills-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const box = createLearning({ root, ...opts })
  const run = box.forConnection()
  return { root, box, run, ask: async (q) => (await run(q))?.answer }
}

test('spoken examples generalise, survive restart and store the rule without the samples', async (t) => {
  const { ask, root } = await fixture(t)
  assert.match(await ask('Jarvis, train price example 2 se 25 aur 3 se 35 aur 10 se 105'), /× 10/)
  assert.equal(await ask('test skill 20'), '205')
  assert.match(await ask('skill price 20'), /Unknown/)
  assert.equal(await ask('save skill'), 'Saved price.')
  const saved = await readFile(join(root, 'skills.json'), 'utf8')
  assert.ok(!saved.includes('105'))
  const restored = createLearning({ root }).forConnection()
  assert.equal((await restored('skill price २५।')).answer, '255')
  assert.match(await ask('train mixed: 1 => 2; 3 => 8; 5 => 9'), /No reliable match/)
  assert.match(await ask('train repeat: 1 => 2; 1 => 3'), /different inputs/)
})
test('learn text transformations, reusable tools, recipes and Hindi replies', async (t) => {
  const { ask } = await fixture(t)
  assert.match(await ask('train welcome: Anu => Hello Anu; Raj => Hello Raj'), /Hello/)
  assert.equal(await ask('test skill Lavish'), 'Hello Lavish')
  await ask('save skill')
  assert.equal(await ask('skill welcome Dev'), 'Hello Dev')
  await ask('train shout: abc => ABC; def => DEF')
  assert.equal(await ask('test skill nice'), 'NICE')
  await ask('cancel skill')
  await ask('seekho marks matlab exam score')
  assert.equal(await ask('skill marks 40 10 4 1'), '150')
  await ask('सीखो मेरा नाम मतलब बोलो लविश')
  assert.equal(await ask('मेरा नाम'), 'लविश')
  await ask('khud seekho results matlab mock test trends')
  assert.match(await ask('test skill 40 10 4 1\n46 9 4 1\n50 7 4 1'), /maximum\n193/)
  assert.equal(await ask('What is accounting?'), undefined)
})
test('confirmed routine always needs separate desktop review', async (t) => {
  const { box, root } = await fixture(t)
  let launches = 0
  const workbench = createTaskWorkbench({ root, code: () => '123456' }).forConnection({
    openApp: () => {
      launches++
    },
  })
  const run = box.forConnection(workbench)
  assert.match((await run('jab main bolu study time tab calculator kholo')).answer, /Learn study time/)
  await run('save skill')
  const result = await run('Study time.')
  assert.match(result.panel.html, /Task confirm 123456/)
  assert.equal(launches, 0)
  assert.match((await run('seekho danger matlab routine: shell run')).answer, /Use routine/)
  assert.match((await run('seekho bad matlab routine: file ../x.txt | uppercase')).answer, /exact local file/)
  assert.match((await run('skill study time other')).answer, /fixed/)
})
test('overwrite and deletion use expiring per-connection review', async (t) => {
  let now = 0
  const { ask, box } = await fixture(t, { clock: () => now })
  await ask('teach greeting: say hello')
  await ask('teach greeting: say hi')
  assert.equal(await ask('greeting'), 'hello')
  const other = box.forConnection()
  assert.match((await other('save skill')).answer, /No pending/)
  now += 121000
  assert.match(await ask('save skill'), /No pending/)
  await ask('teach greeting: say hi')
  await ask('save skill')
  assert.equal(await ask('greeting'), 'hi')
  await ask('forget skill greeting')
  await ask('cancel skill')
  assert.equal(await ask('greeting'), 'hi')
  await ask('forget skill greeting')
  await ask('save skill')
  assert.match(await ask('skill greeting'), /Unknown/)
})
test('local planner can propose pure tools only, and only after a self-test', async (t) => {
  let answer = '["lowercase","word-count"]'
  const { ask } = await fixture(t, { localReply: async () => ({ answer }) })
  assert.match(
    await ask('khud seekho count words here matlab measure the number of words in my paragraph'),
    /lowercase > word-count/,
  )
  assert.equal(await ask('test skill A B C'), '3')
  await ask('save skill')
  answer = '["shell"]'
  assert.match(await ask('khud seekho bad matlab install something'), /No supported/)
  answer = 'not JSON'
  assert.match(await ask('khud seekho bad matlab fix an unknown app'), /No supported/)
  assert.match(await ask('save skill'), /No pending/)
})
test('malformed memory is preserved and interrupted lessons never commit', async (t) => {
  const { root, run } = await fixture(t)
  await writeFile(join(root, 'skills.json'), 'broken')
  assert.match((await run('teach test: say hello')).answer, /preserved/)
  assert.equal(await readFile(join(root, 'skills.json'), 'utf8'), 'broken')
  const fresh = await fixture(t)
  await assert.rejects(fresh.run('teach test: say hello', AbortSignal.abort()))
  assert.match(await fresh.ask('skill test'), /Unknown/)
})
test('lesson-only messages never fall through to chat, model history or app launching', async (t) => {
  const { run } = await fixture(t)
  const socket = new EventEmitter(),
    calls = []
  socket.readyState = socket.OPEN = 1
  socket.send = (s) => {
    const m = JSON.parse(s)
    if (m.type === 'done') socket.emit('answer', m.text)
  }
  attachCloudChat(socket, {
    learning: run,
    allowApps: true,
    launch: async () => calls.push('launch'),
    reply: async (h) => {
      calls.push(h.slice())
      return { answer: 'Hi' }
    },
  })
  async function send(text, type = 'lesson') {
    const out = once(socket, 'answer')
    socket.emit('message', JSON.stringify({ type, text }))
    return (await out)[0]
  }
  await send('open calculator')
  await send('some unrecognised private training input')
  await send('seekho greeting matlab bolo hello', 'ask')
  assert.equal(await send('greeting', 'ask'), 'hello')
  assert.equal(calls.length, 0)
  await send('normal chat', 'ask')
  assert.deepEqual(calls, [[{ role: 'user', content: 'normal chat' }]])
})
test('a failed proposal gets one local repair attempt without exposing saved lessons', async (t) => {
  const prompts = []
  const { ask } = await fixture(t, {
    localReply: async ([request]) => {
      prompts.push(request.content)
      return { answer: prompts.length === 1 ? '["uppercase","square"]' : '["word-count","square"]' }
    },
  })
  await ask('teach greeting: say personal reply')
  assert.match(
    await ask('khud seekho squared count matlab square the number of words'),
    /word-count > square/,
  )
  assert.equal(prompts.length, 2)
  assert.match(prompts[1], /failed its sample run/)
  assert.ok(!prompts.some((s) => s.includes('personal reply')))
  assert.equal(await ask('test skill Hindi and English'), '9')
  await ask('cancel skill')
  assert.match(await ask('khud seekho shabd gino'), /word-count/)
})
