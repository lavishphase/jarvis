import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { attachCloudChat } from '../bridge/cloud-chat.mjs'
import { services, findService, reportInfo, reportKeys, serviceIntent } from '../shared/services.mjs'
import { createServices, providers } from '../bridge/service-reports.mjs'
import { analyse, readTable, codEstimate, samples } from '../shared/service-analysis.mjs'

test('catalogue names, links and Hinglish commands', () => {
  assert.equal(services.length, 166)
  for (const s of services) {
    assert.equal(findService(s.name), s)
    assert.equal(new URL(s.url).protocol, 'https:')
  }
  assert.deepEqual(new Set(reportInfo.keys()), new Set(providers.keys()))
  assert.deepEqual(serviceIntent('Jarvis, Shopify website kholo'), { op: 'open', name: 'Shopify' })
  assert.deepEqual(serviceIntent('Instagram ki report dikhao'), { op: 'report', name: 'Instagram' })
  assert.equal(findService(serviceIntent('service report YouTube').name).name, 'YouTube Studio')
  assert.equal(serviceIntent('open website https://example.org'), null)
})
const env = {
  ...Object.fromEntries(reportKeys.map((k) => [k, 'fake-secret'])),
  TELEGRAM_CHAT_ID: '-10000001',
  JARVIS_TELEGRAM_BOT_TOKEN: '123456:abcdefghijklmnopqrstuvwxyz',
  GA_PROPERTY_ID: '123',
  SHOPIFY_SHOP: 'example.myshopify.com',
  GSC_SITE: 'sc-domain:example.com',
  GITHUB_PUBLIC_REPO: 'lavishphase/jarvis',
  SHEETS_FILE_ID: 'abcdefghijklmn',
}
const fixtures = {
  'YouTube Studio': [{ rows: [[1, 2, 3, 4]] }, '4 lost'],
  'Google Analytics': [{ rows: [{ metricValues: [1, 2, 3].map((value) => ({ value })) }] }, '3 views'],
  'Google Search Console': [{ rows: [{ clicks: 2, impressions: 20, ctr: 0.1, position: 4 }] }, '10% CTR'],
  'Instagram Insights': [
    { instagram_business_account: { followers_count: 5, media_count: 3 } },
    '5 followers',
  ],
  'Meta Business Suite': [{ followers_count: 5, fan_count: 9 }, '9 Page likes'],
  'Telegram Bot API': [{ result: 6 }, '6 chat members'],
  Printful: [{ paging: { total: 1 } }, '1 synced products'],
  Printify: [[{}], '1 shops'],
  Razorpay: [{ items: [{ status: 'captured' }, { status: 'failed' }] }, '1 captured'],
  Shiprocket: [{ data: [{ status: 'RTO delivered' }] }, '1 marked RTO'],
  Shopify: [
    { data: { productsCount: { count: 5 }, ordersCount: { count: 10, precision: 'AT_LEAST' } } },
    'at least 10 accessible orders',
  ],
  GitHub: [{ stargazers_count: 9, forks_count: 3, open_issues_count: 2 }, '9 stars'],
  'Google Sheets': [{ sheets: [{}, {}] }, '2 workbook tabs'],
  Cloudflare: [{ result_info: { total_count: 7 } }, '7 visible zones'],
  Vercel: [{ projects: [{}] }, '1 projects'],
  Netlify: [[{}, {}], '2 sites'],
  HubSpot: [{ total: 27 }, '27 searchable contacts'],
  Airtable: [{ bases: [{}] }, '1 bases'],
  Asana: [{ data: [{}, {}] }, '2 workspaces'],
  Brevo: [{ count: 11 }, '11 contacts'],
  MailerLite: [{ total: 12 }, '12 active subscribers'],
  OpenRouter: [{ data: [{}] }, '1 public model'],
  Ollama: [{ models: [{ size: 2000000000 }] }, '2 GB'],
}
for (const name of providers.keys())
  test('read-only report · ' + name, async () => {
    const [payload, expected] = fixtures[name]
    let options
    const run = createServices({
      env,
      clock: () => Date.UTC(2026, 10, 29),
      request: async (url, opt) => {
        options = opt
        return Response.json(payload)
      },
    })
    const { answer } = await run({ op: 'report', name })
    assert.ok(answer.includes(expected), answer)
    assert.equal(options.redirect, 'error')
    if (reportInfo.get(name)[0].startsWith('28 days')) assert.match(answer, /2026-11-01 to 2026-11-28/)
    assert.doesNotMatch(answer, /fake-secret|abcdef/)
  })
test('no accidental requests, no token leaks', async () => {
  let calls = 0
  const request = async () => {
    calls++
    throw Error('fake-secret')
  }
  const action = { op: 'report', name: 'Shopify' }
  for (const opts of [
    { env: {} },
    { env, offline: true },
    { env: { ...env, SHOPIFY_SHOP: 'example.myshopify.com@other.example' } },
  ])
    await createServices({ ...opts, request })(action)
  const run = createServices({ env, request })
  await run({ ...action, op: 'setup' })
  assert.equal(calls, 0)
  assert.match((await run(action)).answer, /unavailable/)
  assert.equal(calls, 1)
  assert.doesNotMatch((await run(action)).answer, /fake-secret/)
})
test('Apps-only bridge never routes messages to AI', async () => {
  const socket = Object.assign(new EventEmitter(), {
    OPEN: 1,
    readyState: 1,
    send: (s) => out.push(JSON.parse(s)),
  })
  let replies = 0
  const out = []
  attachCloudChat(socket, {
    servicesOnly: true,
    services: createServices({ env: {} }),
    reply: () => {
      replies++
    },
  })
  for (const type of ['ask', 'lesson', 'service'])
    socket.emit('message', JSON.stringify({ type, text: 'service report YouTube' }))
  await new Promise((r) => setImmediate(r))
  assert.equal(replies, 0)
  assert.deepEqual(
    out.map((o) => o.type),
    ['text', 'done'],
  )
  assert.match(out[1].text, /JARVIS_YOUTUBE_ACCESS_TOKEN/)
})
test('CSV templates and totals', () => {
  const expected = {
    'Social media': ['Views', '4,900'],
    Search: ['CTR', '3.03%'],
    Store: ['Contribution', '275'],
    Advertising: ['Spend', '850'],
    Email: ['Delivered', '1,800'],
    Custom: ['Sum', '550'],
  }
  for (const [mode, [key, value]] of Object.entries(expected))
    assert.equal(analyse(mode, samples[mode]).stats[key], value)
  assert.equal(analyse('Custom', 'Item,INR\n"a,\nb","₹1,23,456"', 'INR').stats.Sum, '1,23,456')
  assert.equal(analyse('Social media', 'Views\tSubscribers\n0\t-1').stats['Subscriber change'], '-1')
  for (const text of ['a,b\n1', 'a,a\n1,2', 'a\n"open']) assert.throws(() => readTable(text))
  assert.throws(() => analyse('Store', samples.Email))
})
test('COD with resellable inventory and RTO', () => {
  assert.deepEqual(codEstimate([799, 300, 65, 55, 25, 100, 20]), { expected: 203.2, breakEven: 303.2 })
  assert.equal(codEstimate([799, 300, 65, 55, 25, 100, 100]).expected, -220)
  assert.throws(() => codEstimate([799, 300, 65, 55, 25, 100, 101]))
})
