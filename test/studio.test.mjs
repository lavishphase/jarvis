import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, realpath, readFile, writeFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import { catalogue, createStudio, sample, studioIntent } from '../bridge/studio.mjs'
import { attachCloudChat } from '../bridge/cloud-chat.mjs'
import { readTable } from '../shared/service-analysis.mjs'

test('one draft per SKU with best COD contribution and no supplier leak', () => {
  const { products, quotes, files } = catalogue(sample)
  assert.equal(products.length, 1)
  assert.equal(quotes.length, 2)
  assert.equal(products[0].expected, 203.2)
  assert.equal(products[0].supplier, 'Sample A')
  assert.equal(readTable(files['woocommerce-draft.csv']).records[0][3], '-1')
  assert.deepEqual(readTable(files['shopify-draft.csv']).records[0].slice(3, 5), ['false', 'draft'])
  assert.doesNotMatch(files['catalogue.html'], /Sample A|Sample B/)
  assert.match(
    catalogue(sample.replaceAll('Canvas tote', 'Bag & Go')).files['catalogue.html'],
    /Bag &amp; Go/,
  )
})
test('reject unsafe copy, inconsistent prices and invalid RTO', () => {
  for (const bad of ['=HYPERLINK(1)', '<img>', '+4', '@SUM(1)'])
    assert.throws(() => catalogue(sample.replaceAll('Canvas tote', bad)))
  assert.throws(() => catalogue(sample.replace('799', '800')))
  assert.throws(() => catalogue(sample.replace(',20\n', ',101\n')))
})
test('new folders preserve inputs, drafts and cancelled work', async (t) => {
  const home = await mkdtemp(join(await realpath(tmpdir()), 'studio-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  const studio = createStudio(home)
  const { path } = await studio('setup')
  await assert.rejects(studio('store'), /products.csv/)
  await writeFile(join(path, 'products.csv'), sample)
  const a = await studio('store')
  const b = await studio('store')
  assert.notEqual(a.path, b.path)
  assert.equal(await readFile(join(path, 'products.csv'), 'utf8'), sample)
  assert.match(await readFile(join(a.path, 'suppliers.csv'), 'utf8'), /203.2/)
  await assert.rejects(studio('store', AbortSignal.abort()))
  assert.ok(!(await readdir(join(home, 'JARVIS-Studio'))).some((n) => n.startsWith('.working-')))
})
test('voice and UI commands stay local and exact', async () => {
  assert.equal(studioIntent('Jarvis, final video bana do!'), 'render')
  assert.equal(studioIntent('final video bana do and publish'), null)
  const out = []
  const socket = Object.assign(new EventEmitter(), {
    OPEN: 1,
    readyState: 1,
    send: (s) => out.push(JSON.parse(s)),
  })
  attachCloudChat(socket, {
    studio: async (action) => ({ answer: action }),
    reply: () => assert.fail('AI called'),
  })
  for (const [type, text] of [
    ['ask', 'dropshipping pack bana do'],
    ['service', 'studio demo'],
  ]) {
    socket.emit('message', JSON.stringify({ type, text }))
    await new Promise((r) => setImmediate(r))
  }
  assert.deepEqual(
    out.filter((m) => m.type === 'done').map((m) => m.text),
    ['store', 'demo'],
  )
})
