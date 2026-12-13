import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtemp, rm, readFile, writeFile, mkdir } from 'node:fs/promises'
import { setTimeout as pause } from 'node:timers/promises'
import { createMissions, missionIntent } from '../bridge/missions.mjs'
import { marketTemplate, marketData, simulate, save } from '../bridge/mission-packs.mjs'
import { dailyOrders } from '../bridge/store-audit.mjs'
import { sample } from '../bridge/studio.mjs'
import { campaignReport, cleanClip, extractField, retentionCheck } from '../shared/lab.mjs'

async function setup(t, options = {}) {
  const home = await mkdtemp(join(tmpdir(), 'mission-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  const m = createMissions({ home, ...options })
  const run = async (s) => (await m(missionIntent('mission ' + s))).answer
  const start = async (s) => (await run(s)).match(/Mission ([a-f0-9]{8})/)[1]
  const finish = async (id) => {
    for (let i = 0; i < 200; i++) {
      const job = JSON.parse(await run('dashboard')).find((j) => j.id === id)
      if (!['queued', 'running'].includes(job.state)) {
        await pause(20)
        return job
      }
      await pause(20)
    }
    throw Error('Job timeout')
  }
  return { home, run, start, finish }
}
test('mission parsing is narrow and handles Hinglish amounts', () => {
  assert.equal(
    missionIntent('Jarvis, mujhe ek dropshipping business start karna hai. Budget ₹2,000 hai.').budget,
    2000,
  )
  for (const command of [
    'shorts 31',
    'in 1441 min demo 20',
    'demo 0',
    'demo 20 and buy',
    'bot ../etc',
    'cancel 45',
  ])
    assert.equal(missionIntent('mission ' + command).op, 'help')
  assert.equal(missionIntent('discuss mission planning'), null)
})
test('COD capacity, price floor, supplier selection and market evidence', () => {
  const [p] = simulate(sample, marketData(marketTemplate), 2000).items
  assert.equal(p.supplier, 'Sample A')
  assert.equal(p.units, 3)
  assert.equal(p.expected, 203.2)
  assert.equal(p.floor, 545)
  assert.equal(p.stats.growth, 40)
  assert.equal(simulate(sample, new Map(), 200).items[0].ready, false)
  assert.equal(simulate(sample.replaceAll(',20\n', ',100\n'), new Map(), 2000).items[0].floor, null)
  assert.throws(() => marketData(marketTemplate.replace('60,4', '60,100')))
})
test('queue is serial, handles cancellation, persists completed work and does not replay interrupted requests', async (t) => {
  let active = 0,
    peak = 0
  const { home, start, finish, run } = await setup(t, {
    execute: async ({ root, signal }) => {
      active++
      peak = Math.max(peak, active)
      try {
        await pause(80, null, { signal })
        await save(root, 'test.txt', 'test')
        return { summary: 'ready' }
      } finally {
        active--
      }
    },
  })
  const a = await start('demo 2000'),
    b = await start('demo 3000')
  await run('cancel ' + a)
  assert.equal((await finish(a)).state, 'cancelled')
  assert.equal((await finish(b)).state, 'done')
  assert.equal(peak, 1)
  const c = await start('in 5 min demo 4000')
  const restarted = createMissions({ home })
  assert.match((await restarted(missionIntent('mission status ' + c))).answer, /interrupted/)
  await run('cancel ' + c)
  assert.equal((await finish(c)).state, 'cancelled')
})
test('preserves originals on snapshot recovery and refuses altered copies', async (t) => {
  const { home, start, finish } = await setup(t)
  const input = join(home, 'JARVIS-Studio', 'Input')
  await mkdir(input, { recursive: true })
  await writeFile(join(input, 'notes.txt'), 'before')
  const id = await start('backup')
  const j = await finish(id)
  await writeFile(join(input, 'notes.txt'), 'after')
  const recovered = await finish(await start('restore ' + id))
  assert.equal(await readFile(join(recovered.folder, 'recovered', 'notes.txt'), 'utf8'), 'before')
  assert.equal(await readFile(join(input, 'notes.txt'), 'utf8'), 'after')
  await writeFile(join(j.folder, 'snapshot', 'notes.txt'), 'changed')
  assert.equal((await finish(await start('restore ' + id))).state, 'failed')
})
test('planner, critic and synthesis pass text only', async (t) => {
  const roles = []
  const ai = async (messages) => {
    roles.push(messages[0].content)
    return { answer: 'review ' + roles.length }
  }
  const { start, finish } = await setup(t, { models: [ai, ai] })
  const j = await finish(await start('plan design a logo'))
  assert.equal(j.state, 'done')
  assert.equal(roles.length, 3)
  assert.match(roles[2], /review 1\nreview 2/)
})
test('local preview serves only the selected site with generated markup escaped', async (t) => {
  const { start, finish, run } = await setup(t)
  const j = await finish(await start('app <b>Test</b>'))
  const url = (await run('preview ' + j.id)).split(' ').at(-1)
  assert.match(url, /^http:\/\/127\.0\.0\.1:/)
  const res = await fetch(url)
  assert.match(await res.text(), /&lt;b&gt;Test/)
  assert.equal((await fetch(url + '/other')).status, 404)
})
test('lab only runs registered steps', async (t) => {
  const { run } = await setup(t)
  assert.equal(
    JSON.parse(await run('flow ' + JSON.stringify(['trim-lines > dedupe-lines', ' hi\nhi']))).result,
    'hi',
  )
  assert.equal(JSON.parse(await run('flow ' + JSON.stringify(['unknown', 'hi']))).ok, false)
  assert.throws(() => cleanClip('secret: hidden'))
  assert.equal(cleanClip('a\na\nb'), 'a\nb')
  assert.throws(() => extractField('{}', 'constructor'))
  assert.equal(extractField('{"data":[12]}', 'data.0'), '12')
  assert.match(retentionCheck('second,viewers\n0,50\n2,34'), /16 fewer/)
  assert.match(
    campaignReport('name,previous,views,impressions,clicks,watch_seconds,duration\nA,20,50,100,10,500,20'),
    /viewed 50.0%/,
  )
})
test('daily CEO summary separates order dates', () => {
  const data =
    'order_id,date,payment_status,fulfillment_status,order_total_inr,received_inr,supplier_cost_inr,shipping_cost_inr,fees_inr,ad_cost_inr,refund_inr\nA,2026-12-13,paid,pending,200,200,100,20,5,5,0\nB,2026-12-12,paid,fulfilled,100,100,40,30,5,5,0'
  assert.match(dailyOrders(data, '2026-12-13').summary, /₹70.00/)
})
