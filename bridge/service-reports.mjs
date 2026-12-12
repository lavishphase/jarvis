import { services, reportInfo, findService, searchServices } from '../shared/services.mjs'
const bearer = (token) => ({ Authorization: 'Bearer ' + token })
const requireValue = (s, re) => {
  if (!re.test(s)) throw Error('Invalid setting')
  return s
}
const number = (v) => {
  if (!['string', 'number'].includes(typeof v) || !String(v).trim() || !Number.isFinite(Number(v)))
    throw Error('Invalid metric')
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(Number(v))
}
const size = (a) => {
  if (!Array.isArray(a)) throw Error('Invalid list')
  return a.length
}
const maxBytes = 5 * 1024 * 1024
async function json(res) {
  if (!res.ok || !res.body || Number(res.headers.get('content-length')) > maxBytes) {
    await res.body?.cancel()
    throw Error('Report unavailable')
  }
  const parts = []
  let n = 0
  for await (const chunk of res.body) {
    n += chunk.byteLength
    if (n > maxBytes) throw Error('Response too large')
    parts.push(chunk)
  }
  const data = JSON.parse(Buffer.concat(parts).toString('utf8'))
  if (!data || data.error || data.errors || data.ok === false || data.success === false)
    throw Error('Report failed')
  return data
}

export const providers = new Map([
  [
    'YouTube Studio',
    async ({ get, token, range }) => {
      const params = new URLSearchParams({
        ids: 'channel==MINE',
        ...range,
        metrics: 'views,estimatedMinutesWatched,subscribersGained,subscribersLost',
      })
      const d = await get('https://youtubeanalytics.googleapis.com/v2/reports?' + params, bearer(token))
      if (!d.rows?.length) return 'No data returned for this period.'
      const [views, minutes, gained, lost] = d.rows[0].map(number)
      if (d.rows[0].length !== 4) throw Error()
      return views + ' views · ' + minutes + ' watch minutes · ' + gained + ' gained · ' + lost + ' lost'
    },
  ],
  [
    'Google Analytics',
    async ({ get, token, env, range }) => {
      const property = requireValue(env.GA_PROPERTY_ID, /^\d{1,20}$/)
      const d = await get(
        'https://analyticsdata.googleapis.com/v1beta/properties/' + property + ':runReport',
        bearer(token),
        {
          dateRanges: [range],
          metrics: ['activeUsers', 'sessions', 'screenPageViews'].map((name) => ({ name })),
        },
      )
      if (!d.rows?.length) return 'No data returned for this period.'
      const v = d.rows[0].metricValues
      return (
        number(v[0].value) +
        ' active users · ' +
        number(v[1].value) +
        ' sessions · ' +
        number(v[2].value) +
        ' views'
      )
    },
  ],
  [
    'Google Search Console',
    async ({ get, token, env, range }) => {
      const site = requireValue(env.GSC_SITE, /^(?:sc-domain:[\w.-]+|https?:\/\/[\w.-]+(?:\/[\w./%-]*)?)$/i)
      const d = await get(
        'https://www.googleapis.com/webmasters/v3/sites/' +
          encodeURIComponent(site) +
          '/searchAnalytics/query',
        bearer(token),
        range,
      )
      const r = d.rows?.[0]
      return r
        ? number(r.clicks) +
            ' clicks · ' +
            number(r.impressions) +
            ' impressions · ' +
            number(100 * r.ctr) +
            '% CTR · ' +
            number(r.position) +
            ' average position'
        : 'No data returned for this period.'
    },
  ],
  [
    'Instagram Insights',
    async ({ get, token }) => {
      const r = (
        await get(
          'https://graph.facebook.com/v27.0/me?fields=instagram_business_account%7Bfollowers_count%2Cmedia_count%7D',
          bearer(token),
        )
      ).instagram_business_account
      return number(r.followers_count) + ' followers · ' + number(r.media_count) + ' media items'
    },
  ],
  [
    'Meta Business Suite',
    async ({ get, token }) => {
      const r = await get(
        'https://graph.facebook.com/v27.0/me?fields=followers_count,fan_count',
        bearer(token),
      )
      return number(r.followers_count) + ' Facebook followers · ' + number(r.fan_count) + ' Page likes'
    },
  ],
  [
    'Telegram Bot API',
    async ({ get, token, env }) => {
      requireValue(token, /^\d{5,16}:[\w-]{20,100}$/)
      const id = requireValue(env.TELEGRAM_CHAT_ID, /^(?:-?\d{1,20}|@[a-zA-Z][\w]{3,31})$/)
      return (
        number(
          (
            await get(
              'https://api.telegram.org/bot' +
                token +
                '/getChatMemberCount?chat_id=' +
                encodeURIComponent(id),
            )
          ).result,
        ) + ' chat members'
      )
    },
  ],
  [
    'Printful',
    async ({ get, token }) =>
      number((await get('https://api.printful.com/store/products?limit=1', bearer(token))).paging.total) +
      ' synced products',
  ],
  [
    'Printify',
    async ({ get, token }) =>
      number(size(await get('https://api.printify.com/v1/shops.json', bearer(token)))) + ' shops',
  ],
  [
    'Razorpay',
    async ({ get, token, env }) => {
      const key = Buffer.from(token + ':' + env.JARVIS_RAZORPAY_KEY_SECRET).toString('base64')
      const { items } = await get('https://api.razorpay.com/v1/payments?count=25', {
        Authorization: 'Basic ' + key,
      })
      return (
        number(size(items)) +
        ' payments on first page · ' +
        items.filter((x) => x.status === 'captured').length +
        ' captured · ' +
        items.filter((x) => x.status === 'failed').length +
        ' failed'
      )
    },
  ],
  [
    'Shiprocket',
    async ({ get, token }) => {
      const { data } = await get('https://apiv2.shiprocket.in/v1/external/orders?per_page=25', bearer(token))
      return (
        number(size(data)) +
        ' orders on first page · ' +
        data.filter((x) => /RTO/i.test(x.status)).length +
        ' marked RTO'
      )
    },
  ],
  [
    'Shopify',
    async ({ get, token, env }) => {
      const shop = requireValue(env.SHOPIFY_SHOP, /^[a-z0-9][a-z0-9-]{0,59}\.myshopify\.com$/)
      const r = await get(
        'https://' + shop + '/admin/api/2026-07/graphql.json',
        { 'X-Shopify-Access-Token': token },
        {
          query: 'query JarvisCounts { ordersCount { count precision } productsCount { count precision } }',
        },
      )
      const count = (c) => (c.precision === 'AT_LEAST' ? 'at least ' : '') + number(c.count)
      return count(r.data.ordersCount) + ' accessible orders · ' + count(r.data.productsCount) + ' products'
    },
  ],
  [
    'GitHub',
    async ({ get, env }) => {
      const repo = requireValue(env.GITHUB_PUBLIC_REPO, /^[a-zA-Z0-9-]+\/[a-zA-Z0-9_-][\w.-]{0,99}$/)
      const r = await get('https://api.github.com/repos/' + repo)
      return (
        number(r.stargazers_count) +
        ' stars · ' +
        number(r.forks_count) +
        ' forks · ' +
        number(r.open_issues_count) +
        ' open issues including PRs'
      )
    },
  ],
  [
    'Google Sheets',
    async ({ get, token, env }) => {
      const id = requireValue(env.SHEETS_FILE_ID, /^[\w-]{10,150}$/)
      return (
        number(
          size(
            (
              await get(
                'https://sheets.googleapis.com/v4/spreadsheets/' + id + '?fields=sheets(properties(sheetId))',
                bearer(token),
              )
            ).sheets,
          ),
        ) + ' workbook tabs'
      )
    },
  ],
  [
    'Cloudflare',
    async ({ get, token }) =>
      number(
        (await get('https://api.cloudflare.com/client/v4/zones?per_page=5', bearer(token))).result_info
          .total_count,
      ) + ' visible zones',
  ],
  [
    'Vercel',
    async ({ get, token }) =>
      number(size((await get('https://api.vercel.com/v9/projects?limit=20', bearer(token))).projects)) +
      ' projects on first page',
  ],
  [
    'Netlify',
    async ({ get, token }) =>
      number(size(await get('https://api.netlify.com/api/v1/sites?per_page=20', bearer(token)))) +
      ' sites on first page',
  ],
  [
    'HubSpot',
    async ({ get, token }) =>
      number(
        (
          await get('https://api.hubapi.com/crm/v3/objects/contacts/search', bearer(token), {
            limit: 1,
            properties: ['hs_object_id'],
          })
        ).total,
      ) + ' searchable contacts',
  ],
  [
    'Airtable',
    async ({ get, token }) =>
      number(size((await get('https://api.airtable.com/v0/meta/bases', bearer(token))).bases)) +
      ' bases on first page',
  ],
  [
    'Asana',
    async ({ get, token }) =>
      number(
        size(
          (await get('https://app.asana.com/api/1.0/workspaces?limit=100&opt_fields=gid', bearer(token)))
            .data,
        ),
      ) + ' workspaces on first page',
  ],
  [
    'Brevo',
    async ({ get, token }) =>
      number((await get('https://api.brevo.com/v3/contacts?limit=1', { 'api-key': token })).count) +
      ' contacts',
  ],
  [
    'MailerLite',
    async ({ get, token }) =>
      number(
        (
          await get(
            'https://connect.mailerlite.com/api/subscribers?limit=0&filter%5Bstatus%5D=active',
            bearer(token),
          )
        ).total,
      ) + ' active subscribers',
  ],
  [
    'OpenRouter',
    async ({ get }) =>
      number(size((await get('https://openrouter.ai/api/v1/models')).data)) + ' public model listings',
  ],
  [
    'Ollama',
    async ({ get }) => {
      const r = await get('http://127.0.0.1:11434/api/tags')
      return (
        number(size(r.models)) +
        ' local models · ' +
        number(r.models.reduce((s, m) => s + Number(m.size), 0) / 1e9) +
        ' GB listed'
      )
    },
  ],
])

export function createServices({
  env = process.env,
  offline = false,
  openWebsite,
  request = fetch,
  clock = Date.now,
} = {}) {
  return async ({ op, name }, signal = new AbortController().signal) => {
    if (op === 'find' || op === 'list') {
      const matches = name ? searchServices(name) : services
      return {
        answer:
          matches.length +
          ' services. ' +
          matches
            .slice(0, 10)
            .map((x) => x.name)
            .join(', ') +
          ' · Open APPS to browse the full list.',
      }
    }
    const item = findService(name)
    if (!item) return { answer: 'Unknown service. Use service find followed by a keyword.' }
    if (op === 'open') {
      if (offline) return { answer: 'Website opening is disabled in Offline mode.' }
      if (!openWebsite) return { answer: 'Use Open site in the dashboard.' }
      return openWebsite(item.url, signal)
    }
    const provider = providers.get(item.name)
    if (!provider) return { answer: item.name + ' has a website shortcut only. No live report is connected.' }
    const [info, keys] = reportInfo.get(item.name)
    const required = keys.split(' ').filter(Boolean)
    const missing = required.filter((k) => !env[k]?.trim())
    if (offline && item.name !== 'Ollama') return { answer: 'Online reports are disabled in Offline mode.' }
    if (missing.length)
      return {
        answer: 'Set ' + missing.join(', ') + ' in .env.local and restart JARVIS. Keep tokens out of chat.',
      }
    if (op === 'setup') return { answer: info + '. Settings present. Access has not been checked.' }
    if (op !== 'report') return { answer: 'Unknown service action.' }
    const now = clock()
    const date = (days) => new Date(now - days * 86400000).toISOString().slice(0, 10)
    const range = { startDate: date(28), endDate: date(1) }
    async function get(url, headers = {}, body) {
      signal.throwIfAborted()
      const res = await request(url, {
        redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(16000)]),
        method: body ? 'POST' : 'GET',
        headers: {
          Accept: 'application/json',
          ...headers,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      })
      return json(res)
    }
    try {
      const answer = await provider({ get, token: env[required[0]]?.trim(), env, range })
      const period = info.startsWith('28 days') ? ' · ' + range.startDate + ' to ' + range.endDate : ''
      return { answer: item.name + period + ' · ' + answer }
    } catch {
      signal.throwIfAborted()
      return {
        answer:
          item.name +
          ' report unavailable. Check configuration, permissions, quota and connectivity. No metrics inferred.',
      }
    }
  }
}
