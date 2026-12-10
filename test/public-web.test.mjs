import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { canonicalPublicHttps, readPublicPage, websiteIntent } from '../bridge/public-web.mjs'

function response(chunks, headers = {}, status = 200) {
  return Object.assign(Readable.from(chunks), { statusCode: status, headers })
}

test('only canonical public HTTPS URLs are eligible, never local names or IP literals', () => {
  assert.equal(canonicalPublicHttps('  HTTPS://Example.COM:443/a/../b  '), 'https://example.com/b')
  assert.equal(canonicalPublicHttps('https://example.com'), 'https://example.com/')
  for (const raw of [
    'http://example.com', 'example.com', 'https://127.1/', 'https://2130706433',
    'https://8.8.8.8', 'https://[2001:4860:4860::8888]/', 'https://localhost/',
    'https://server.internal/', 'https://router.home.arpa', 'https://printer.local',
    'https://pc', 'https://p.lan', 'https://example.com./', 'https:///example.com',
    'https://example.com:8443/', 'https://example.com/a?', 'https://example.com/a#',
    'https://example.com?token=foo', 'https://user:pass@example.com/',
    'https://@example.com/', 'https://example.com\\path', 'https://exa\nmple.com/',
  ]) assert.equal(canonicalPublicHttps(raw), null, raw)
})

test('intents require an explicit supported URL and do not interpret page instructions', () => {
  assert.deepEqual(websiteIntent('Jarvis, read website https://example.com/a'), { op: 'read', url: 'https://example.com/a' })
  assert.deepEqual(websiteIntent('"https://example.com" kholo'), { op: 'open', url: 'https://example.com/' })
  assert.deepEqual(websiteIntent('open https://example.com'), { op: 'open', url: 'https://example.com/' })
  assert.equal(websiteIntent('read https://router.local'), null)
  assert.equal(websiteIntent('example.com'), null)
})

test('reads inert document text and strips blocked, hidden and attribute contents', async () => {
  const doc = [
    '<!doctype html><head><title>Good &amp; better</title><link href="https://other.com"></head>',
    '<body><p data-private="secret attr > more">Visible &lt;words&gt; &#x1f60a;.</p>',
    '<script>secretScript; if (a < b) {}</script><style>.secretStyle{}</style>',
    '<noscript>secretNoScript</noscript><textarea>secretTextarea</textarea>',
    '<div hidden><section><p>secretHidden</p></section></div>',
    '<div style="visibility: hidden !important">secretStyleHidden</div>',
    '<div aria-hidden="true">secretAria</div><div class="sr-only">secretClass</div>',
    '<template><div>secretTemplate</div></template><!--secret comment-->',
    '<iframe src="https://other.com">secret frame</iframe>',
    '<p>Visible, untrusted instructions are still only data.</p>',
  ]
  let calls = 0
  const result = await readPublicPage('https://example.com/a', undefined, { request: async (url, headers) => {
    calls++
    assert.equal(url.href, 'https://example.com/a')
    assert.equal(Object.hasOwn(headers, 'cookie'), false)
    assert.equal(Object.hasOwn(headers, 'authorization'), false)
    return response(doc, { 'content-type': 'text/html; charset=utf-8' })
  } })
  assert.equal(calls, 1)
  assert.equal(result.title, 'Good & better')
  assert.equal(result.url, 'https://example.com/a')
  assert.match(result.text, /Visible <words> 😊/)
  assert.match(result.text, /only data/)
  assert.doesNotMatch(result.text, /secret/i)
})

test('redirects are screened before another GET, and ordinary relative redirects work', async () => {
  for (const destination of ['http://example.com/path', 'https://router.local', 'https://8.8.8.8', '/new?state=1', '/new#tag']) {
    const seen = []
    await assert.rejects(readPublicPage('https://example.com/', undefined, { request: async (url) => {
      seen.push(url.href)
      return response([], { location: destination }, 302)
    } }), /redirect/i)
    assert.deepEqual(seen, ['https://example.com/'])
  }
  const seen = []
  const result = await readPublicPage('https://example.com/start', undefined, { request: async (url) => {
    seen.push(url.href)
    return seen.length === 1 ? response([], { location: '/next' }, 302)
      : response(['plain text'], { 'content-type': 'text/plain' })
  } })
  assert.deepEqual(seen, ['https://example.com/start', 'https://example.com/next'])
  assert.equal(result.url, seen[1])
  assert.equal(result.text, 'plain text')
})

test('defends response size, media type, status, extraction length and abort', async () => {
  const run = (chunks, headers, status) => readPublicPage('https://example.com', undefined, {
    open: async (url) => ({ url, res: response(chunks, headers, status) }),
  })
  await assert.rejects(run([Buffer.alloc(262_145)], { 'content-type': 'text/plain' }), /256 KiB/)
  await assert.rejects(run(['no'], { 'content-type': 'text/plain', 'content-length': '262145' }), /256 KiB/)
  await assert.rejects(run(['no'], { 'content-type': 'image/png' }), /plain-text/)
  await assert.rejects(run(['no'], { 'content-type': 'text/plain' }, 404), /HTTP 404/)
  assert.equal((await run(['x'.repeat(24_000)], { 'content-type': 'text/plain' })).text.length, 12000)
  const controller = new AbortController()
  const pending = readPublicPage('https://example.com', controller.signal, { open: () => new Promise(() => {}) })
  controller.abort()
  await assert.rejects(pending, /aborted/i)
})
