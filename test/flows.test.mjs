import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { recipes, runFlow } from '../public/flows.mjs'
import { toolCommand } from '../bridge/tool-command.mjs'
import { workbenchIntent, createTaskWorkbench, validateTaskPlan } from '../bridge/task-workbench.mjs'
import { parseRoutine } from '../bridge/routines.mjs'
import { EventEmitter } from 'node:events'
import { attachCloudChat } from '../bridge/cloud-chat.mjs'

test('recipe examples, per-row and multiple outputs', () => {
  for (const [title, s, input] of recipes) assert.ok(runFlow(s, input).result, title)
  assert.equal(runFlow('each square > sum + mean', '1\n2\n3').result, 'sum\n14\n\nmean\n4.666666666667')
  assert.equal(toolCommand('Jarvis, kaam jodo each exam-score > mean: 40 10 4 1\\n46 9 4 1'), '162.5')
  assert.match(runFlow('srt-draft > srt-to-vtt', '3 | A\nB').result, /00:00:03.000 --> 00:00:06.000/)
})
test('bad stages and invalid rows stop with context', () => {
  assert.throws(() => runFlow('each square > mean', '3\nno'), /row 2/)
  assert.throws(() => runFlow('each square', '1\n'.repeat(151)), /150/)
  for (const spec of [
    'mean + sum > square',
    'nonexistent',
    'each mean + median',
    'square > '.repeat(13) + 'mean',
  ])
    assert.throws(() => runFlow(spec, '3'))
  assert.match(toolCommand('flow imaginary: private'), /Unknown tool/)
})
test('routine steps validate before approval', () => {
  for (const s of [
    'file ../notes.txt | trim-lines',
    'file notes.txt | bad',
    'app a.exe /f',
    'reel one | two',
    'site https://localhost/',
    'shell echo',
    'app X ;; '.repeat(6) + 'app X',
  ])
    assert.throws(() => parseRoutine(s, validateTaskPlan))
  assert.equal(
    parseRoutine('khol Calculator ;; audit orders.csv ;; reel One | Two | Three', validateTaskPlan).steps
      .length,
    3,
  )
})
test('routine uses the desktop workbench without chat fallback', async () => {
  const socket = new EventEmitter(),
    calls = [],
    sent = []
  socket.readyState = socket.OPEN = 1
  socket.send = (s) => sent.push(JSON.parse(s))
  attachCloudChat(socket, {
    reply: () => {
      calls.push('remote')
    },
    taskWorkbench: async (intent) => {
      calls.push(intent.routine)
      return { answer: 'review' }
    },
  })
  socket.emit(
    'message',
    JSON.stringify({ type: 'ask', text: 'routine: app Calculator ;; file notes.txt | checklist' }),
  )
  await new Promise((r) => setImmediate(r))
  assert.deepEqual(calls, [true])
  assert.equal(sent.at(-1).text, 'review')
})
test('offline desktop routine processes input only after review and preserves source', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'jarvis-routine-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const inbox = join(root, 'task-inbox'),
    source = join(inbox, 'notes.txt')
  await mkdir(inbox)
  await writeFile(source, 'Maths\nMaths\nPhysics')
  const box = createTaskWorkbench({ root, code: () => '123456', allowWeb: false })
  const done = new Promise((resolve) => box.subscribe(resolve))
  const calls = []
  const action = box.forConnection({
    openApp: async (name) => {
      calls.push(name)
      return { done: true, answer: 'opened' }
    },
  })
  const ask = (text) => action(workbenchIntent(text), new AbortController().signal)
  await assert.rejects(ask('routine: site https://example.com'), /Web access is off/)
  const review = await ask('routine: file notes.txt | dedupe-lines > checklist ;; app Calculator')
  assert.match(review.panel.html, /dedupe-lines/)
  await ask('task confirm 000000')
  assert.deepEqual(await readdir(root), ['task-inbox'])
  assert.deepEqual(calls, [])
  await ask('task confirm 123456')
  assert.match((await done).title, /COMPLETE/)
  assert.deepEqual(calls, ['Calculator'])
  const dir = (await readdir(root)).find((d) => d !== 'task-inbox')
  assert.equal(await readFile(join(root, dir, 'step-1-result.txt'), 'utf8'), '- [ ] Maths\n- [ ] Physics')
  assert.equal(await readFile(source, 'utf8'), 'Maths\nMaths\nPhysics')
})
test('batch creates fresh copies, isolates bad inputs and records results', async (t) => {
  const { runFiles } = await import('../scripts/batch-files.mjs')
  const root = await mkdtemp(join(tmpdir(), 'jarvis-files-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const dir = join(root, 'batch-inbox')
  await mkdir(dir)
  await writeFile(join(dir, 'one.txt'), '2\n3\n')
  await writeFile(join(dir, 'two.txt'), 'invalid')
  await writeFile(join(dir, 'skip.exe'), 'no')
  const spec = 'each square > sum'
  const { output, results } = await runFiles(root, spec)
  assert.equal(results.length, 2)
  assert.equal(await readFile(join(output, results.find((r) => r.file).file), 'utf8'), '13')
  assert.match(results.find((r) => r.error).error, /row 1/)
  assert.notEqual((await runFiles(root, spec)).output, output)
  assert.equal(await readFile(join(dir, 'one.txt'), 'utf8'), '2\n3\n')
})
