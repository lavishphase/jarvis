import { isIP } from 'node:net'
import { MAX_REDIRECTS, PROXY_UA, requestOnce, vetTarget } from './net.mjs'

const MAX_BYTES = 256 * 1024
const MAX_TEXT = 12_000
const TIMEOUT_MS = 8_000
const INVALID_TLD = /(?:^|\.)(?:localhost|local|localdomain|internal|intranet|lan|corp|home|onion|test|invalid|example|arpa)$/i

export function canonicalPublicHttps(raw) {
  if (typeof raw !== 'string') return null
  raw = raw.trim()
  if (raw.length > 2048 || !/^https:\/\//i.test(raw) || /[\\?#\s\p{Cc}]/u.test(raw)) return null
  const authority = /^https:\/\/([^/]*)/i.exec(raw)?.[1]
  if (!authority || authority.includes('@')) return null
  try {
    const url = vetTarget(raw)
    const host = url.hostname
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        !host.includes('.') || host.endsWith('.') || INVALID_TLD.test(host) ||
        isIP(host.replace(/^\[|\]$/g, '')) || !host.split('.').every((x) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(x))) return null
    return url.href
  } catch {
    return null
  }
}

export function websiteIntent(text) {
  if (typeof text !== 'string') return null
  const input = text.trim().replace(/^(?:hey\s+)?jarvis[, ]+/i, '')
  const prefix = /^(open|read|summari[sz]e)(?: (?:website|webpage|page|site))?\s+(?:"([^"]+)"|(\S+))$/i.exec(input)
  const suffix = /^(?:"([^"]+)"|(\S+))\s+(?:website\s+)?(?:(khol do|kholo|open karo)|(padh lo|padho|read karo))\.?$/i.exec(input)
  if (!prefix && !suffix) return null
  const candidate = prefix ? prefix[2] ?? prefix[3] : suffix[1] ?? suffix[2]
  const bare = /^(?:[\w-]+\.)+(?:com|org|net|in|io|co|edu|gov|uk|app|dev)(?:\/[^\s]*)?$/i.test(candidate)
  const url = canonicalPublicHttps(bare ? 'https://' + candidate : candidate)
  if (!url) return null
  return { op: prefix ? prefix[1].toLowerCase() === 'open' ? 'open' : 'read' : suffix[3] ? 'open' : 'read', url }
}

// openRemote permits general HTTP redirects for existing bridge callers. This
// feature has stricter eligibility, so use its same guarded requestOnce for
// each GET only after checking the next URL. No browser session is involved.
async function openPublicRemote(start, headers, timeoutMs, signal, request = requestOnce) {
  let url = start
  for (let hop = 0; ; hop++) {
    signal?.throwIfAborted()
    const res = await request(url, headers, timeoutMs)
    if (signal?.aborted) { res.destroy(); signal.throwIfAborted() }
    const status = res.statusCode ?? 0
    if (status >= 300 && status < 400 && typeof res.headers.location === 'string') {
      res.destroy()
      if (hop >= MAX_REDIRECTS) throw new Error('Too many page redirects.')
      let next
      try {
        const location = res.headers.location
        if (/[?#\\\s\p{Cc}]/u.test(location) || /^(?:https:)?\/\/[^/]*@/i.test(location)) throw new Error('Not a public HTTPS URL')
        next = canonicalPublicHttps(new URL(location, url).href)
      } catch { /* a malformed redirect is rejected below */ }
      if (!next) throw new Error('Page redirect was not an eligible public HTTPS URL.')
      url = new URL(next)
      continue
    }
    return { res, url }
  }
}

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…' }
const compact = (text) => text.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim()
function clean(text) {
  return compact(text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,12});/gi, (entity, x) => {
    if (x[0] !== '#') return NAMED[x.toLowerCase()] ?? entity
    const n = /^#x/i.test(x) ? Number.parseInt(x.slice(2), 16) : Number(x.slice(1))
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ' '
  }))
}

const SKIP = new Set(['script', 'style', 'noscript', 'template', 'svg', 'canvas', 'iframe', 'object', 'embed', 'applet'])
const RAW = new Set(['script', 'style', 'noscript', 'iframe', 'textarea', 'title', 'xmp', 'noembed', 'noframes', 'plaintext'])
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'])
const ATTR = /([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>\x60]+)))?/g

function hides(attrs) {
  for (const attr of attrs.matchAll(ATTR)) {
    const name = attr[1].toLowerCase()
    const value = clean(attr[2] ?? attr[3] ?? attr[4] ?? '')
    if (name === 'hidden' || name === 'inert' || name === 'aria-hidden' && value.toLowerCase() === 'true') return true
    if (name === 'style' && /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse))\b/i.test(value)) return true
    if (name === 'class' && /(?:^|\s)(?:hidden|visually-hidden|sr-only)(?:\s|$)/i.test(value)) return true
  }
  return false
}

function tagEnd(html, at) {
  let quote
  for (let i = at; i < html.length; i++) {
    const c = html[i]
    if (quote) { if (c === quote) quote = undefined }
    else if (c === '"' || c === "'") quote = c
    else if (c === '>') return i
    else if (c === '<') return -1
  }
  return -1
}

function extractHtml(html) {
  const pieces = []
  let title = ''
  let length = 0
  const stack = []
  for (let i = 0; i < html.length && length < MAX_TEXT; ) {
    const frame = stack.at(-1)
    if (html[i] !== '<') {
      const next = html.indexOf('<', i)
      const end = next < 0 ? html.length : next
      if (!frame?.skip) {
        const line = clean(html.slice(i, end))
        if (line) { pieces.push(line); length += line.length + 1 }
      }
      i = end
      continue
    }
    if (html.startsWith('<!--', i)) {
      const end = html.indexOf('-->', i + 4)
      if (end < 0) break
      i = end + 3
      continue
    }
    if (html.startsWith('<!', i) || html.startsWith('<?', i)) {
      const end = tagEnd(html, i + 2)
      if (end < 0) break
      i = end + 1
      continue
    }
    const match = /^<(\/?)([a-z][a-z0-9:-]*)(?=[\s/>])/i.exec(html.slice(i, i + 128))
    if (!match) { i++; continue }
    const end = tagEnd(html, i + match[0].length)
    if (end < 0) break
    const tag = match[2].toLowerCase()
    const attrs = html.slice(i + match[0].length, end)
    i = end + 1
    if (match[1]) {
      const at = stack.findLastIndex((x) => x.tag === tag)
      if (at >= 0) stack.length = at
      continue
    }
    const hidden = hides(attrs)
    if (RAW.has(tag)) {
      if (tag === 'plaintext') break
      const close = new RegExp('</' + tag + '\\s*>', 'gi')
      close.lastIndex = i
      const found = close.exec(html)
      if (!found) break
      if (!title && tag === 'title' && !hidden && (!frame?.skip || frame?.tag === 'head' && !frame.hidden)) {
        title = clean(html.slice(i, found.index)).slice(0, 240)
      }
      i = close.lastIndex
      continue
    }
    if (!VOID.has(tag)) {
      if (stack.length >= 200) break
      stack.push({ tag, hidden, skip: Boolean(frame?.skip || hidden || SKIP.has(tag) || tag === 'head') })
    }
  }
  return { title, text: pieces.join(' ').slice(0, MAX_TEXT).trimEnd() }
}

export async function readPublicPage(raw, signal, { open = openPublicRemote, request } = {}) {
  const canonical = canonicalPublicHttps(raw)
  if (!canonical) throw new Error('Use an eligible public HTTPS URL without credentials, query or fragment.')
  const local = AbortSignal.timeout(25_000)
  const guard = signal ? AbortSignal.any([local, signal]) : local
  guard.throwIfAborted()
  let res
  const discard = () => res?.destroy()
  const connect = Promise.resolve(open(new URL(canonical), {
    accept: 'text/html, application/xhtml+xml, text/plain',
    'accept-encoding': 'identity',
    'user-agent': PROXY_UA,
  }, TIMEOUT_MS, guard, request)).then((opened) => {
    if (guard.aborted) {
      opened?.res?.destroy()
      guard.throwIfAborted()
    }
    return opened
  })
  let rejectAbort
  const abort = () => { discard(); rejectAbort?.(guard.reason) }
  guard.addEventListener('abort', abort, { once: true })
  try {
    const aborted = new Promise((_, reject) => { rejectAbort = reject })
    const opened = await Promise.race([connect, aborted])
    res = opened.res
    guard.throwIfAborted()
    const url = canonicalPublicHttps(String(opened.url))
    if (!url) throw new Error('Page redirect was not an eligible public HTTPS URL.')
    if (res.statusCode !== 200) throw new Error('The public page returned HTTP ' + (res.statusCode ?? 'unknown') + '.')
    const header = String(res.headers?.['content-type'] ?? '')
    const type = header.split(';')[0].trim().toLowerCase()
    if (!['text/html', 'application/xhtml+xml', 'text/plain'].includes(type)) throw new Error('Only public HTML or plain-text pages can be read.')
    const encoding = String(res.headers?.['content-encoding'] ?? 'identity').trim().toLowerCase()
    if (encoding !== 'identity') throw new Error('Compressed page responses are not supported.')
    if (Number(res.headers?.['content-length']) > MAX_BYTES) throw new Error('Public page exceeds the 256 KiB limit.')
    let bytes = 0
    const chunks = []
    for await (const part of res) {
      guard.throwIfAborted()
      const chunk = Buffer.isBuffer(part) ? part : Buffer.from(part)
      bytes += chunk.length
      if (bytes > MAX_BYTES) throw new Error('Public page exceeds the 256 KiB limit.')
      chunks.push(chunk)
    }
    guard.throwIfAborted()
    const body = Buffer.concat(chunks)
    const charset = /charset="?([\w-]+)/i.exec(header)?.[1] ??
      (type === 'text/plain' ? undefined : /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(body.subarray(0, 2048).toString('latin1'))?.[1])
    let decoded
    try { decoded = new TextDecoder(charset ?? 'utf-8').decode(body) }
    catch { decoded = body.toString('utf-8') }
    const result = type === 'text/plain' ? { title: '', text: compact(decoded).slice(0, MAX_TEXT).trimEnd() } : extractHtml(decoded)
    return { url, title: result.title || new URL(url).hostname, text: result.text }
  } catch (error) {
    guard.throwIfAborted()
    throw error
  } finally {
    guard.removeEventListener('abort', abort)
    discard()
  }
}
