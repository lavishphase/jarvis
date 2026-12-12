export const samples = {
  'Social media':
    'Title,Views,Likes,Comments,Shares,Subscribers gained\nStudy tips,1400,88,12,14,18\nExam checklist,900,86,22,16,25\nRevision routine,2600,103,11,8,33',
  Search:
    'Query,Clicks,Impressions,Position\npractice problems,39,530,3.4\nbiology notes,16,1760,8.1\nexam tips,24,320,2.5',
  Advertising:
    'Campaign,Impressions,Clicks,Spend,Orders,Revenue\nReels,5000,170,600,15,4950\nSearch,2500,55,250,6,1980',
  Store:
    'Product,Revenue,Product cost,Shipping,Fees,Ad spend,Refunds\nTee,799,330,80,18,90,0\nMug,349,160,75,10,110,0',
  Email: 'Campaign,Delivered,Opens,Clicks\nLaunch,1000,310,89\nReminder,800,205,65',
  Custom: 'Item,Amount\nFirst,200\nSecond,350',
}
export function readTable(source) {
  if (typeof source !== 'string' || !source.trim() || source.length > 2_000_000)
    throw Error('Select a non-empty CSV or TSV file up to 2 MB.')
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const delimiter = text.split('\n', 1)[0].includes('\t') ? '\t' : ','
  const rows = []
  let row = [],
    value = '',
    state = 'start'
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? '\n'
    if (state === 'quote') {
      if (c === '"' && text[i + 1] === '"') {
        value += '"'
        i++
      } else if (c === '"') state = 'end'
      else value += c
    } else if (c === delimiter || c === '\n') {
      row.push(value.trim())
      value = ''
      state = 'start'
      if (row.length > 120) throw Error('Maximum 120 columns.')
      if (c === '\n') {
        if (row.some(Boolean)) rows.push(row)
        row = []
        if (rows.length > 10001) throw Error('Maximum 10,000 data rows.')
      }
    } else if (c === '"' && state === 'start') state = 'quote'
    else if (state === 'end' || c === '"') throw Error('Unexpected CSV quote.')
    else {
      state = 'value'
      value += c
    }
  }
  if (state === 'quote' || rows.length < 2)
    throw Error('Include a header row and at least one complete data row.')
  const [headers, ...records] = rows
  if (headers.some((h) => !h) || new Set(headers.map((h) => h.toLowerCase())).size !== headers.length)
    throw Error('Use unique, non-empty column names.')
  if (records.some((r) => r.length !== headers.length))
    throw Error('Column counts differ. Quote cells containing commas.')
  return { headers, records }
}
const aliases = {
  label:
    'title|video title|content|post title|query|top queries|top pages|campaign|campaign name|product|product name|item|date|name',
  views: 'views|video views|plays|post views',
  likes: 'likes|reactions',
  comments: 'comments|replies',
  shares: 'shares|reposts',
  subs: 'subscribers gained|subscribers|follows|new followers',
  impressions: 'impressions|impr.',
  clicks: 'clicks|link clicks|unique clicks',
  orders: 'orders|purchases|conversions',
  spend: 'spend|ad spend|amount spent (inr)|ad cost|cost',
  revenue: 'revenue|sales|conversion value|total sales|purchase conversion value|order total inr',
  cost: 'product cost|supplier cost|supplier cost inr|cogs',
  shipping: 'shipping|shipping cost|shipping cost inr',
  fees: 'fees|fees inr',
  refunds: 'refunds|refund|refund inr',
  delivered: 'delivered|emails delivered',
  opens: 'opens|unique opens',
  amount: 'amount|total|value',
}
const format = (n) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 })
const divide = (n, d, m = 1) => (d ? format((n * m) / d) : '—')
const pct = (n, d) => (d ? divide(n, d, 100) + '%' : '—')
function numeric(s) {
  const t = s.replace(/^[₹$€£]\s*/, '')
  if (!/^-?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d+)?$/.test(t)) throw Error()
  const v = Number(t.replaceAll(',', ''))
  if (!Number.isFinite(v) || Math.abs(v) > 1e14) throw Error()
  return v
}
export function analyse(mode, source, chosen = '') {
  const { headers, records } = readTable(source)
  const find = (k) =>
    headers.findIndex((h) => aliases[k].split('|').includes(h.toLowerCase().replaceAll('_', ' ')))
  const label = find('label')
  const required = {
    'Social media': ['views'],
    Search: ['impressions', 'clicks'],
    Advertising: ['spend', 'revenue'],
    Store: ['revenue', 'cost', 'shipping', 'fees', 'spend', 'refunds'],
    Email: ['delivered', 'opens', 'clicks'],
    Custom: ['amount'],
  }[mode]
  if (!required) throw Error('Select a report type.')
  const extras =
    mode === 'Social media'
      ? ['likes', 'comments', 'shares', 'subs']
      : mode === 'Advertising'
        ? ['orders', 'clicks', 'impressions']
        : []
  const fields = [...required, ...extras.filter((k) => find(k) >= 0)]
  const indexes = fields.map((k) => (mode === 'Custom' && chosen ? headers.indexOf(chosen) : find(k)))
  const absent = fields.filter((_, i) => indexes[i] < 0)
  if (absent.length)
    throw Error(
      'Missing columns: ' +
        absent.map((k) => aliases[k].split('|')[0]).join(', ') +
        '. Use the template or Custom.',
    )
  const rows = records.map((record, i) => {
    const r = { title: record[label]?.slice(0, 130) || 'Row ' + (i + 1) }
    for (const [j, key] of fields.entries()) {
      try {
        r[key] = numeric(record[indexes[j]])
        if (mode !== 'Custom' && key !== 'subs' && r[key] < 0) throw Error()
      } catch {
        throw Error(
          'Check data row ' +
            (i + 1) +
            ', column ' +
            headers[indexes[j]] +
            '. Use numeric values and explicit zeros.',
        )
      }
    }
    return r
  })
  const sum = (k) => rows.reduce((a, r) => a + r[k], 0)
  let stats = {},
    rank,
    metric,
    tip
  if (mode === 'Social media') {
    const used = ['likes', 'comments', 'shares'].filter((k) => fields.includes(k))
    const actions = used.reduce((a, k) => a + sum(k), 0)
    stats = { Views: format(sum('views')), 'Avg views': divide(sum('views'), rows.length) }
    if (used.length) stats['Actions / views'] = pct(actions, sum('views'))
    if (fields.includes('subs')) stats['Subscriber change'] = format(sum('subs'))
    rank = (r) => r.views
    metric = 'Views'
    tip = used.length
      ? 'Actions include ' +
        used.join(', ') +
        '. Compare the highest-view topics with their engagement before repeating a format.'
      : 'Add likes, comments or shares for an engagement rate.'
  } else if (mode === 'Search') {
    stats = {
      Clicks: format(sum('clicks')),
      Impressions: format(sum('impressions')),
      CTR: pct(sum('clicks'), sum('impressions')),
    }
    rank = (r) => r.impressions
    metric = 'Impressions'
    const ctr = sum('clicks') / sum('impressions')
    const low = rows
      .filter((r) => r.impressions && r.clicks / r.impressions < ctr)
      .sort((a, b) => b.impressions - a.impressions)[0]
    tip = low
      ? 'Review title and search intent for “' +
        low.title +
        '”. CTR ' +
        pct(low.clicks, low.impressions) +
        ' is below the file average.'
      : 'Compare CTR across similar search positions.'
  } else if (mode === 'Advertising') {
    stats = {
      Spend: format(sum('spend')),
      Revenue: format(sum('revenue')),
      ROAS: divide(sum('revenue'), sum('spend')),
    }
    if (fields.includes('orders')) stats['Cost per order'] = divide(sum('spend'), sum('orders'))
    if (fields.includes('clicks') && fields.includes('impressions'))
      stats.CTR = pct(sum('clicks'), sum('impressions'))
    rank = (r) => r.revenue - r.spend
    metric = 'Revenue less ads'
    tip = 'Subtract fulfilment costs and refunds before setting a new advertising budget.'
  } else if (mode === 'Store') {
    rank = (r) => r.revenue - r.cost - r.shipping - r.fees - r.spend - r.refunds
    metric = 'Contribution'
    const net = rows.reduce((a, r) => a + rank(r), 0)
    stats = {
      Revenue: format(sum('revenue')),
      Contribution: format(net),
      Margin: pct(net, sum('revenue')),
      'Negative rows': format(rows.filter((r) => rank(r) < 0).length),
    }
    tip = 'Use gross revenue before refunds. Contribution excludes unlisted expenses and taxes.'
  } else if (mode === 'Email') {
    stats = {
      Delivered: format(sum('delivered')),
      'Open rate': pct(sum('opens'), sum('delivered')),
      'Click rate': pct(sum('clicks'), sum('delivered')),
    }
    rank = (r) => r.clicks
    metric = 'Clicks'
    tip = 'Use unique opens and clicks for recipient-level rates.'
  } else {
    stats = {
      Sum: format(sum('amount')),
      Mean: divide(sum('amount'), rows.length),
      Minimum: format(Math.min(...rows.map((r) => r.amount))),
      Maximum: format(Math.max(...rows.map((r) => r.amount))),
    }
    rank = (r) => r.amount
    metric = headers[indexes[0]]
    tip = 'Values use the units in your selected column.'
  }
  const ranked = rows
    .map((r) => ({ title: r.title, value: rank(r) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5)
    .map((r) => ({ title: r.title, value: format(r.value) }))
  return { count: rows.length, stats, metric, ranked, tip }
}
export function codEstimate([price, cost, forward, reverse, fee, ads, rto]) {
  const values = [price, cost, forward, reverse, fee, ads, rto]
  if (values.some((x) => typeof x !== 'number' || !Number.isFinite(x) || x < 0 || x > 1e9) || rto > 100)
    throw Error('Use positive amounts or zero, with RTO between 0 and 100%.')
  const returned = rto / 100
  const beforeAds = (1 - returned) * (price - cost - fee) - forward - returned * reverse
  return { expected: Number((beforeAds - ads).toFixed(2)), breakEven: Number(beforeAds.toFixed(2)) }
}
