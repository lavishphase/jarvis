import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createPersonalDesk, personalDeskIntent } from '../bridge/personal-desk.mjs'

test('completed quiz results survive restart, do not store answers, and leave study dates alone', async t => {
  const root = await mkdtemp(join(tmpdir(), 'jarvis-study-history-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  let now = new Date(2026, 11, 12, 12)
  const cfg = { root, clock: () => now }
  let desk = createPersonalDesk(cfg)
  const send = (input) => desk(personalDeskIntent(input))
  for (const op of ['results', 'weak', 'week']) assert.equal(personalDeskIntent('Jarvis, study ' + op), 'study ' + op)
  await send('study add: Accounting | What is FIFO? | saved sample')
  await send('study add: Law | What is bailment? | saved definition')
  const path = join(root, 'desk.json')
  const before = JSON.parse(await readFile(path, 'utf8'))
  await send('study quiz 1 Accounting')
  await send('study quiz stop')
  assert.match((await send('study results')).answer, /No completed/)
  await send('study quiz 1 Accounting')
  await send('study answer: a different response')
  await send('study quiz 1 Law')
  await send('study quiz skip')
  await send('study quiz 1 ACCOUNTING')
  await send('study answer: saved Sample')
  desk = createPersonalDesk(cfg)
  assert.match((await send('study results')).answer, /1\/1 exact/)
  assert.match((await send('study weak')).answer, /Law: 1\/1 different or skipped[\s\S]*Accounting: 1\/2/)
  assert.match((await send('study week')).answer, /3 completed quizzes[\s\S]*1\/3 exact · 1 different wording · 1 skipped/)
  const after = JSON.parse(await readFile(path, 'utf8'))
  assert.deepEqual(after.cards, before.cards)
  assert.deepEqual(after.items, before.items)
  assert.doesNotMatch(JSON.stringify(after.studyHistory), /different response|saved sample|saved definition/i)
  now = new Date(2026, 11, 19, 12)
  assert.match((await send('study week')).answer, /0 completed quizzes/)
  assert.match((await send('study results')).answer, /1\/1 exact/)
})
