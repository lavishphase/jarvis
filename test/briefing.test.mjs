import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { withBriefing, latestExport } from '../bridge/briefing.mjs'
import { personalDeskIntent } from '../bridge/personal-desk.mjs'

test('daily commands work in both scripts and reject added instructions', () => {
  for (const q of ['आज का अपडेट क्या है।', 'Jarvis, aaj ka kya update hai?', 'daily briefing'])
    assert.equal(personalDeskIntent(q), 'today')
  assert.equal(personalDeskIntent('daily briefing then publish'), null)
})
test('a failed subsystem does not hide the tasks and the briefing respects cancellation', async () => {
  const desk = withBriefing(
    async (cmd) => ({ answer: cmd }),
    async () => {
      throw Error('failure')
    },
    async () => 'Export found',
  )
  const signal = new AbortController().signal
  assert.match((await desk('today', signal)).answer, /today.*unavailable.*Export found/s)
  assert.equal((await desk('list', signal)).answer, 'list')
  await assert.rejects(desk('today', AbortSignal.abort()), { name: 'AbortError' })
})
test('briefing only shows finished Studio exports and known filenames', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'briefing-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  for (const dir of ['Demo-abcdef', 'Export-xxxxxx']) {
    const root = join(home, 'JARVIS-Studio', dir)
    await mkdir(root, { recursive: true })
    await writeFile(join(root, 'final.mp4'), 'sample')
    await writeFile(join(root, 'private.txt'), 'secret')
  }
  const text = await latestExport(home)
  assert.match(text, /Export-xxxxxx.*final.mp4/)
  assert.doesNotMatch(text, /private|Demo|secret/)
})
