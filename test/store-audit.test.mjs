import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createStoreAudit, storeIntent } from '../bridge/store-audit.mjs'

const signal = () => new AbortController().signal
async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), 'jarvis-store-test-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const inboxRoot = join(root, 'inbox')
  const reportsRoot = join(root, 'reports')
  const handler = createStoreAudit({ enabled: true, inboxRoot, reportsRoot })
  const run = (text) => handler(storeIntent(text), signal())
  await run('store template')
  const template = await readFile(join(inboxRoot, 'orders-template.csv'), 'utf8')
  const csv = (rows, name = 'orders.csv') => writeFile(join(inboxRoot, name), template + rows.join('\r\n') + '\r\n')
  return { root, inboxRoot, reportsRoot, run, template, csv }
}

test('store commands support names, never paths', () => {
  assert.deepEqual(storeIntent('Jarvis, store audit "Dec sales.csv"'), { op: 'audit', name: 'Dec sales.csv' })
  assert.deepEqual(storeIntent('"orders.csv" ka order audit karo'), { op: 'audit', name: 'orders.csv' })
  assert.deepEqual(storeIntent('store audit orders.csv'), { op: 'audit', name: 'orders.csv' })
  assert.deepEqual(storeIntent('store CSV template bana do'), { op: 'template' })
  for (const input of ['store audit "../private.csv"', 'store audit "C:\\private.csv"', 'store audit "CON.csv"']) {
    assert.deepEqual(storeIntent(input), { op: 'help' })
  }
  assert.equal(storeIntent('post the reel'), null)
})

test('template is blank and is never overwritten', async (t) => {
  const { inboxRoot, run, template } = await setup(t)
  assert.equal(template.trim().split('\n').length, 1)
  assert.match(template, /^order_id,date,payment_status,fulfillment_status,/)
  await writeFile(join(inboxRoot, 'orders-template.csv'), 'existing content')
  await run('store template')
  assert.equal(await readFile(join(inboxRoot, 'orders-template.csv'), 'utf8'), 'existing content')
})

test('report separates fulfillment and payment and keeps order IDs out of the report', async (t) => {
  const { csv, run, reportsRoot } = await setup(t)
  await csv([
    '"secret-id-A",2026-12-10,paid,fulfilled,1000,1000,400,50,30,70,100',
    'secret-id-B,2026-12-10,unpaid,pending,500,0,100,20,0,0,0',
    'secret-id-C,2026-12-10,partial,fulfilled,100,60,50,5,1,0,5',
    'secret-id-D,2026-12-10,paid,returned,200,200,50,20,10,0,200',
  ])
  const result = await run('"orders.csv" ka order audit karo')
  assert.match(result.answer, /4 order records checked, 1 pending, and 4 with exceptions/)
  assert.match(result.panel.html, /₹955\.00/)
  assert.match(result.panel.html, /₹149\.00/)
  const names = await readdir(reportsRoot)
  assert.equal(names.length, 1)
  const report = await readFile(join(reportsRoot, names[0]), 'utf8')
  assert.match(report, /Remaining balance on active orders: ₹540\.00/)
  assert.match(report, /Refunds: ₹305\.00/)
  assert.match(report, /\| paid \| 2 \| ₹1200\.00 \| ₹1200\.00 \| ₹300\.00/)
  assert.match(report, /\| fulfilled \| 2 \| ₹1100\.00 \| ₹1060\.00 \| ₹105\.00/)
  assert.match(report, /negative recorded contribution: -₹1\.00/)
  assert.doesNotMatch(report, /secret-id/)
})

test('integer paise and explicit zero amounts; empty and bad inputs create no report', async (t) => {
  const { csv, run, reportsRoot, inboxRoot, template } = await setup(t)
  assert.match((await run('store audit "orders-template.csv"')).answer, /no orders yet/)
  await csv(['ID,2026-12-10,paid,fulfilled,100,100,20,,0,0,0'], 'bad.csv')
  assert.match((await run('store audit bad.csv')).answer, /blanks are not zero/)
  await writeFile(join(inboxRoot, 'extra.csv'), template.trim() + ',customer_email\n')
  assert.match((await run('store audit extra.csv')).answer, /extra columns/)
  await assert.rejects(readdir(reportsRoot), { code: 'ENOENT' })
  await csv([
    'id1,2026-12-10,paid,fulfilled,0.30,0.30,0.10,0.20,0,0,0',
    'id2,2026-12-10,paid,fulfilled,0.01,0.01,0,0,0,0,0',
  ])
  assert.match((await run('store audit orders.csv')).panel.html, /Recorded contribution: ₹0\.01/)
})

test('duplicates, invalid dates and refunds above received stop the audit', async (t) => {
  const { csv, run } = await setup(t)
  const row = 'ID,2026-12-10,paid,fulfilled,100,100,20,10,0,0,0'
  await csv([row, row])
  assert.match((await run('store audit orders.csv')).answer, /duplicate order ID/)
  await csv([row.replace('2026-12-10', '2026-02-30')])
  assert.match((await run('store audit orders.csv')).answer, /real date/)
  await csv([row.replace(/,0$/, ',100.01')])
  assert.match((await run('store audit orders.csv')).answer, /refund cannot exceed/)
})

test('reject misdirected file reads even if asked by filename', { skip: process.platform === 'win32' }, async (t) => {
  const { root, inboxRoot, run, template, reportsRoot } = await setup(t)
  const outside = join(root, 'external.csv')
  await writeFile(outside, template + 'ID,2026-12-10,paid,fulfilled,100,100,20,0,0,0,0\n')
  await symlink(outside, join(inboxRoot, 'linked.csv'))
  assert.match((await run('store audit linked.csv')).answer, /not a link or folder/)
  await assert.rejects(readdir(reportsRoot), { code: 'ENOENT' })
})
