import assert from 'node:assert/strict'
import { EventEmitter, once } from 'node:events'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { attachCloudChat } from '../bridge/cloud-chat.mjs'
import { createPersonalDesk, personalDeskIntent } from '../bridge/personal-desk.mjs'

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'jarvis-desk-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  return { root, clock: () => new Date(2026, 11, 11, 12) }
}
const idFrom = (result) => result.answer.match(/\[([0-9a-f]{8})\]/)[1]

test('direct Hinglish desk commands do not grab normal conversation', () => {
  assert.equal(personalDeskIntent('Jarvis, yaad rakh: Blue HUD'), 'note add: Blue HUD')
  assert.equal(personalDeskIntent('hey Jarvis aaj ke kaam'), 'today')
  assert.equal(personalDeskIntent('Remember what we discussed?'), null)
  assert.equal(personalDeskIntent('desktop controls'), null)
})

test('persists notes, goals and deadlines across bridge restarts', async (t) => {
  const cfg = await fixture(t)
  let desk = createPersonalDesk(cfg)
  const note = idFrom(await desk('note add: अपना HUD नीला रखो\nClean cuts'))
  const todo = idFrom(await desk('todo add: Revise Sale of Goods | due 2026-12-11'))
  await desk('goal add: Finish revision | due 2026-12-12')
  assert.match((await desk('todo add: impossible | due 2026-02-30')).answer, /real due date/)
  desk = createPersonalDesk(cfg)
  assert.match((await desk('show ' + note)).answer, /अपना HUD नीला रखो\nClean cuts/)
  assert.match((await desk('find: CUTS')).answer, /Clean cuts/)
  assert.doesNotMatch((await desk('today')).answer, /Finish revision/)
  assert.match((await desk('today')).answer, /Revise Sale of Goods/)
  assert.match((await desk('done ' + note)).answer, /Notes cannot/)
  await desk('done ' + todo)
  assert.match((await desk('report')).answer, /Open tasks\/goals: 1 .*Completed today: 1/)
  await desk('reopen ' + todo)
  assert.match((await desk('report')).answer, /Open tasks\/goals: 2 .*Completed today: 0/)
  await desk('remove ' + note)
  assert.match((await desk('show ' + note)).answer, /No entry/)
})

test('serializes simultaneous commands, refuses pre-aborted writes and never wipes malformed state', async (t) => {
  const cfg = await fixture(t)
  const desk = createPersonalDesk(cfg)
  await Promise.all(Array.from({ length: 8 }, (_, i) => desk('todo add: Task ' + i)))
  assert.match((await desk('report')).answer, /todo: 8/)
  await assert.rejects(desk('note add: Never written', AbortSignal.abort()), { name: 'AbortError' })
  assert.match((await desk('list note')).answer, /No matching/)
  const path = join(cfg.root, 'desk.json')
  await writeFile(path, 'broken')
  assert.match((await desk('note add: New note')).answer, /existing entries were not reset/)
  assert.equal(await readFile(path, 'utf8'), 'broken')
})

test('HUD only routes desk commands to the authenticated desktop path; never forwards entries to a model', async (t) => {
  const cfg = await fixture(t)
  const sent = []
  function connect(personalDesk) {
    const socket = new EventEmitter()
    socket.OPEN = socket.readyState = 1
    socket.send = (payload) => {
      const frame = JSON.parse(payload)
      if (frame.type === 'done') socket.emit('done', frame)
    }
    attachCloudChat(socket, { personalDesk, reply: async (messages) => {
      sent.push(messages)
      return { answer: 'Chat reply' }
    } })
    return async (text) => {
      const done = once(socket, 'done')
      socket.emit('message', JSON.stringify({ type: 'ask', id: 'desk-ask', text }))
      const [frame] = await done
      assert.equal(frame.ask, 'desk-ask')
      return frame
    }
  }
  const local = connect(createPersonalDesk(cfg))
  assert.match((await local('Jarvis, yaad rakh: Local only preference')).text, /Saved locally/)
  assert.match((await local('desk list note')).text, /Local only preference/)
  assert.match((await local('study add: Exam | Secret question | Secret answer')).text, /Flashcard saved locally/)
  assert.doesNotMatch((await local('study next Exam')).text, /Secret answer/)
  assert.match((await connect()('study next Exam')).text, /Start-JARVIS-Desktop/)
  const saved = await local('desk note add: निजी शब्द :: Private definition || Private question? :: Hidden answer')
  const noteId = saved.text.match(/\[([0-9a-f]{8})\]/)[1]
  const cmd = 'study from note ' + noteId + ': Private'
  assert.match((await connect()(cmd)).text, /Start-JARVIS-Desktop/)
  assert.match((await local(cmd)).text, /saved locally: 2/)
  assert.match((await local('study next Private')).text, /निजी शब्द/)
  assert.doesNotMatch((await local('study next Private')).text, /Private definition|Hidden answer/)
  assert.equal((await local('Say hello')).text, 'Chat reply')
  assert.match((await connect()('desk list note')).text, /Start-JARVIS-Desktop/)
  assert.equal(sent.length, 1)
  assert.doesNotMatch(JSON.stringify(sent), /Local only preference|Secret answer|Private definition|Hidden answer/)
})

test('study commands preserve old desk records and persist private questions and spaced reviews', async (t) => {
  const cfg = await fixture(t)
  let day = new Date(2026, 11, 31, 21)
  const options = { ...cfg, clock: () => day }
  let desk = createPersonalDesk(options)
  const note = idFrom(await desk('note add: Keep this old note'))
  assert.equal(personalDeskIntent('Jarvis, study next'), 'study next')
  assert.equal(personalDeskIntent('Study abroad?'), null)
  assert.match((await desk('study add: Law | Question only')).answer, /Use study add/)
  const law = idFrom(await desk('study add: Law | Pledge? | Section 172'))
  await desk('study add: Physics | Force unit? | Newton')
  assert.match((await desk('study add: LAW | PLEDGE? | Something else')).answer, /already/)
  assert.match((await desk('study due law')).answer, /1 due/)
  assert.doesNotMatch((await desk('study next law')).answer, /Section 172|Newton/)
  assert.match((await desk(`study check ${law}: section   172`)).answer, /Matches/)
  assert.match((await desk(`study check ${law}: §172`)).answer, /differently worded/)
  const plan = (await desk('study plan 30 law')).answer
  assert.match(plan, /2 min: Recall up to 1/)
  assert.equal([...plan.matchAll(/^(\d+) min:/gm)].reduce((sum, m) => sum + Number(m[1]), 0), 30)
  assert.match((await desk('study plan 5')).answer, /10 to 180/)
  assert.match((await desk(`study rate ${law} good`)).answer, /2027-01-01/)
  assert.match((await desk(`study rate ${law} good`)).answer, /Already scheduled/)
  desk = createPersonalDesk(options)
  assert.match((await desk('study stats LAW')).answer, /Due: 0.*2027-01-01/)
  assert.match((await desk('show ' + note)).answer, /Keep this old note/)
  day = new Date(2027, 0, 1, 8)
  assert.match((await desk('study next law')).answer, /Pledge/)
  assert.match((await desk(`study rate ${law} again`)).answer, /2027-01-01/)
  assert.match((await desk(`study rate ${law} good`)).answer, /2027-01-02/)
  assert.match((await desk(`study reveal ${law}`)).answer, /Section 172/)
})

test('study quiz selects local topic cards and scores exact matches without changing review dates', async t => {
  const {root,clock} = await fixture(t)
  const desk = createPersonalDesk({root,clock})
  async function ask(text) {
    const intent = personalDeskIntent(text)
    assert.notEqual(intent,null)
    return (await desk(intent,new AbortController().signal)).answer
  }
  assert.match(await ask('study add: Law | First legal term? | A'),/saved/)
  assert.match(await ask('study add: Law | Second legal term? | A'),/saved/)
  assert.match(await ask('study add: Maths | Unrelated? | B'),/saved/)
  const stored = await readFile(join(root,'desk.json'),'utf8')
  assert.match(await ask('study quiz 5 Law'),/Question 1 of 2/)
  assert.match(await ask('study quiz 2 Maths'),/already running/)
  assert.match(await ask('study answer: a'),/Matches.*Question 2 of 2/s)
  assert.match(await ask('study quiz skip'),/Quiz finished: 1\/2 exact matches; 1 skipped/)
  assert.match(await ask('study answer: A'),/No quiz/)
  const saved = JSON.parse(await readFile(join(root,'desk.json'),'utf8'))
  assert.deepEqual(saved.cards, JSON.parse(stored).cards)
  assert.deepEqual(saved.items, JSON.parse(stored).items)
  assert.deepEqual(saved.studyHistory[0].attempts.map(a => a.outcome), ['exact', 'skipped'])
  assert.match(await ask('study quiz 2 Maths'),/Unrelated/)
  assert.match(await ask('study quiz stop'),/Quiz stopped/)
})


test('note-to-card import is atomic, deduplicated, and survives bridge restart', async t => {
  const cfg = await fixture(t)
  let desk = createPersonalDesk(cfg)
  const bad = idFrom(await desk('note add: Valid :: Answer\nMissing delimiter'))
  const before = await readFile(join(cfg.root,'desk.json'), 'utf8')
  assert.match((await desk('study from note ' + bad + ': Exam')).answer, /row 2.*No cards were saved/)
  assert.equal(await readFile(join(cfg.root,'desk.json'), 'utf8'), before)
  const task = idFrom(await desk('todo add: Term :: Answer'))
  assert.match((await desk('study from note ' + task + ': Exam')).answer, /No note/)
  const note = idFrom(await desk('note add: Pledge :: Security\r\nPLEDGE :: Ignore this duplicate\nWhat section? :: 172'))
  const cmd = 'study from note ' + note.toUpperCase() + ': Exam'
  assert.equal(personalDeskIntent('Jarvis, ' + cmd), cmd)
  assert.match((await desk(cmd)).answer, /saved locally: 2 .*Duplicates skipped: 1/)
  desk = createPersonalDesk(cfg)
  assert.match((await desk('study from note ' + note + ': eXAM')).answer, /saved locally: 0 .*Duplicates skipped: 3/)
  assert.match((await desk('study stats Exam')).answer, /Flashcards: 2 .*Due: 2/)
  const stored = JSON.parse(await readFile(join(cfg.root, 'desk.json'), 'utf8'))
  assert.deepEqual(stored.cards.map(card => [card.question, card.answer]), [
    ['What does this mean? Pledge', 'Security'],
    ['What section?', '172'],
  ])
  assert.match((await desk('show ' + note)).answer, /Ignore this duplicate/)
})
