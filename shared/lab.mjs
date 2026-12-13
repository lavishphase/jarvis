import { readTable } from './service-analysis.mjs'
export function campaignReport(source) {
  const { headers, records } = readTable(source)
  if (headers.join(',').toLowerCase() !== 'name,previous,views,impressions,clicks,watch_seconds,duration')
    throw Error('Match the example columns.')
  const items = records.map(([name, ...values]) => {
    if (!name || values.some((v) => !/^\d{1,10}(?:\.\d{1,3})?$/.test(v)))
      throw Error('Use a name and positive numbers or zero.')
    const [before, views, impressions, clicks, watch, duration] = values.map(Number)
    if (clicks > impressions || !duration) throw Error('Check clicks and duration.')
    return {
      name,
      growth: before ? (100 * (views - before)) / before : null,
      views,
      ctr: impressions ? (100 * clicks) / impressions : null,
      retention: views ? (100 * watch) / views / duration : null,
    }
  })
  const f = (x) => (x === null ? 'unknown' : x.toFixed(1) + '%')
  const rank = (k) => items.filter((i) => i[k] !== null).sort((a, b) => b[k] - a[k])[0]
  return [
    'Largest relative increase · ' + (rank('growth')?.name ?? 'unknown'),
    'Highest CTR · ' + (rank('ctr')?.name ?? 'unknown'),
    'Highest average viewed · ' + (rank('retention')?.name ?? 'unknown'),
    'Compare similar periods and audiences. These are descriptive rates.',
    ...items
      .slice(0, 100)
      .map((i) => i.name + ' · growth ' + f(i.growth) + ' · CTR ' + f(i.ctr) + ' · viewed ' + f(i.retention)),
  ].join('\n')
}
export function retentionCheck(text) {
  const { headers, records } = readTable(text)
  if (headers.join(',').toLowerCase() !== 'second,viewers') throw Error('Use second,viewers.')
  let last = -1,
    prev = 0
  const losses = []
  for (const [s, n] of records) {
    if (!/^\d{1,8}$/.test(s) || !/^\d{1,12}$/.test(n) || +s <= last)
      throw Error('Use increasing seconds and whole viewer counts.')
    if (prev > +n) losses.push({ drop: prev - Number(n), from: last, to: Number(s) })
    last = +s
    prev = +n
  }
  return (
    losses
      .sort((a, b) => b.drop - a.drop)
      .slice(0, 5)
      .map((x) => x.from + '–' + x.to + 's · ' + x.drop + ' fewer viewers. Review the cut and audio.')
      .join('\n') || 'No declines in these samples.'
  )
}
export function cleanClip(s) {
  if (
    !s.trim() ||
    s.length > 7500 ||
    /password|bearer|token|api.?key|otp|private.key|secret|upi.?pin|\b\d{6,}\b|[\w-]{30,}/i.test(s)
  )
    throw Error('Potential secret or unsuitable text. Remove private fields.')
  return [
    ...new Set(
      s
        .split(/\r?\n/)
        .map((v) => v.trim())
        .filter(Boolean),
    ),
  ]
    .sort()
    .join('\n')
}
export function extractField(json, path) {
  if (!/^[\w-]+(?:\.[\w-]+){0,10}$/.test(path)) throw Error('Use a dot path such as data.0.title')
  let obj = JSON.parse(json)
  for (const key of path.split('.')) {
    if (obj === null || typeof obj !== 'object' || !Object.hasOwn(obj, key)) throw Error('Field missing.')
    obj = obj[key]
  }
  return JSON.stringify(obj, null, 2)
}
