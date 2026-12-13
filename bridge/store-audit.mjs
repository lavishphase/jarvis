import { randomUUID } from 'node:crypto'
import { lstat, mkdir, open, realpath, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join, relative } from 'node:path'

const FILENAME = /^[a-z0-9][a-z0-9 _.-]{0,75}\.csv$/i
const RESERVED = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])\./i
const COLUMNS = [
  'order_id', 'date', 'payment_status', 'fulfillment_status', 'order_total_inr', 'received_inr',
  'supplier_cost_inr', 'shipping_cost_inr', 'fees_inr', 'ad_cost_inr', 'refund_inr',
]
const PAY = ['unpaid', 'partial', 'paid']
const SHIP = ['pending', 'fulfilled', 'cancelled', 'returned']
const MAX_BYTES = 2 * 1024 * 1024
const MAX_ORDERS = 5000
const safeName = (value) => typeof value === 'string' && FILENAME.test(value) && !RESERVED.test(value)
const html = (value) => String(value).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const panel = (title, lines) => ({
  title,
  html: lines.map((line) => '<p class="hud-note">' + html(line) + '</p>').join(''),
  accent: 'cyan',
  anim: 'materialise',
})

export function storeIntent(text) {
  if (typeof text !== 'string') return null
  const input = text.trim().replace(/^(?:hey\s+)?jarvis[, ]+/i, '')
  if (/^(?:store template|dropshipping template|(?:store|order) csv template(?: bana do)?)[.!]?$/i.test(input)) {
    return { op: 'template' }
  }
  const request = /^(?:store audit|audit orders(?: from)?|dropshipping audit)\s+(?:"([^"]+)"|([\w. -]+?))[.!]?$/i.exec(input) ??
    /^(?:"([^"]+)"|([\w. -]+?))\s+ka (?:store|order|profit) audit (?:kar do|karo|kr do)[.!]?$/i.exec(input)
  if (request) {
    const name = (request[1] ?? request[2]).trim()
    return safeName(name) ? { op: 'audit', name } : { op: 'help' }
  }
  return /^(?:store audit|audit orders|dropshipping audit)(?:\s|$)/i.test(input) ? { op: 'help' } : null
}

function csvRows(source) {
  const text = source.replace(/^\uFEFF/, '')
  const rows = []
  let fields = []
  let field = ''
  let state = 'empty'
  const addField = () => {
    fields.push(field.trim())
    if (fields.length > COLUMNS.length) throw new Error('The CSV has extra columns. Use the JARVIS template without customer fields.')
    field = ''
    state = 'empty'
  }
  const addRow = () => {
    addField()
    if (fields.some(Boolean) || fields.length !== 1) rows.push(fields)
    fields = []
    if (rows.length > MAX_ORDERS + 1) throw new Error('Audit at most 5,000 orders in one file.')
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (state === 'quoted') {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') state = 'closed'
      else if (c === '\n' || c === '\r') throw new Error('Each CSV record must fit on one line.')
      else field += c
    } else if (c === ',') {
      addField()
    } else if (c === '\r' || c === '\n') {
      if (c === '\r' && text[i + 1] === '\n') i++
      addRow()
    } else if (state === 'closed' || (c === '"' && state !== 'empty')) {
      throw new Error('Invalid CSV quoting. Save as UTF-8 comma-separated CSV.')
    } else if (c === '"') {
      state = 'quoted'
    } else {
      state = 'plain'
      field += c
    }
    if (field.length > 128) throw new Error('A CSV field is too long. Use order IDs and numeric fields only.')
  }
  if (state === 'quoted') throw new Error('A quoted CSV field was not closed.')
  if (field || fields.length || state !== 'empty') addRow()
  return rows
}

const money = (source) => {
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(source)) throw new Error('all amounts must specify non-negative INR with up to two decimals (zero is 0; blanks are not zero)')
  const [rupees, decimals = ''] = source.split('.')
  return BigInt(rupees) * 100n + BigInt(decimals.padEnd(2, '0'))
}
const inr = (p) => {
  const n = p < 0n ? -p : p
  return (p < 0n ? '-₹' : '₹') + (n / 100n) + '.' + String(n % 100n).padStart(2, '0')
}
const zeros = () => ({ count: 0, booked: 0n, received: 0n, refunds: 0n, costs: 0n, contribution: 0n })
const add = (bucket, values) => {
  bucket.count++
  for (const key of ['booked', 'received', 'refunds', 'costs', 'contribution']) bucket[key] += values[key]
}

function audit(source) {
  const rows = csvRows(source)
  const header = rows.shift()
  if (!header || header.length !== COLUMNS.length || COLUMNS.some((name, i) => header[i] !== name)) {
    throw new Error('The header does not match the JARVIS template. Remove all extra columns, including customer details.')
  }
  if (!rows.length) throw new Error('The CSV has no orders yet. The template is blank, so no figures were invented.')
  const ids = new Set()
  const exceptions = []
  const payment = Object.fromEntries(PAY.map((p) => [p, zeros()]))
  const fulfillment = Object.fromEntries(SHIP.map((p) => [p, zeros()]))
  const total = { ...zeros(), supplier: 0n, shipping: 0n, fees: 0n, ads: 0n, outstanding: 0n }
  for (const [index, fields] of rows.entries()) {
    const n = index + 1
    try {
      if (fields.length !== COLUMNS.length) throw new Error('expected every column in the template')
      const [id, date, pay, ship, ...raw] = fields
      if (!/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(id)) throw new Error('order ID must contain only letters, numbers, dashes or underscores')
      if (ids.has(id.toLowerCase())) throw new Error('duplicate order ID; use one row per order')
      ids.add(id.toLowerCase())
      const time = Date.parse(date + 'T00:00:00Z')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== date) {
        throw new Error('use a real date in YYYY-MM-DD format')
      }
      if (!PAY.includes(pay) || !SHIP.includes(ship)) throw new Error('use valid payment and fulfillment statuses from the template instructions')
      const [booked, received, supplier, shipping, fees, ads, refunds] = raw.map(money)
      if (received > booked || refunds > received) throw new Error('amount received cannot exceed order total, and refund cannot exceed amount received')
      if ((pay === 'unpaid' && received !== 0n) || (pay === 'partial' && (received === 0n || received === booked)) ||
          (pay === 'paid' && received !== booked)) throw new Error('payment status and amounts disagree')
      const costs = supplier + shipping + fees + ads
      const contribution = received - refunds - costs
      const outstanding = ship === 'cancelled' || ship === 'returned' ? 0n : booked - received
      const values = { booked, received, refunds, costs, contribution }
      add(total, values)
      add(payment[pay], values)
      add(fulfillment[ship], values)
      Object.assign(total, {
        supplier: total.supplier + supplier, shipping: total.shipping + shipping,
        fees: total.fees + fees, ads: total.ads + ads, outstanding: total.outstanding + outstanding,
      })
      const flags = []
      if (ship === 'pending') flags.push('fulfillment pending')
      if (ship === 'fulfilled' && outstanding > 0n) flags.push('fulfilled with balance outstanding: ' + inr(outstanding))
      if (refunds > 0n) flags.push('refund: ' + inr(refunds))
      if (contribution < 0n) flags.push('negative recorded contribution: ' + inr(contribution))
      if (flags.length) exceptions.push('Order record ' + n + ': ' + flags.join('; '))
    } catch (error) {
      throw new Error('Order record ' + n + ': ' + error.message)
    }
  }
  return { total, payment, fulfillment, exceptions }
}

function reportOf({ total, payment, fulfillment, exceptions }) {
  const table = (groups) => [
    '| Status | Orders | Order total | Received | Refunds | Recorded costs | Recorded contribution |',
    '|---|---:|---:|---:|---:|---:|---:|',
    ...Object.entries(groups).map(([name, v]) =>
      '| ' + name + ' | ' + v.count + ' | ' + ['booked', 'received', 'refunds', 'costs', 'contribution'].map((k) => inr(v[k])).join(' | ') + ' |'),
    '',
  ]
  return [
    '# Store order and contribution audit', '', 'Snapshot of the supplied CSV; no live store data.', '',
    '- Orders: ' + total.count,
    '- Gross order value (includes cancelled and returned orders): ' + inr(total.booked),
    '- Amount received: ' + inr(total.received),
    '- Refunds: ' + inr(total.refunds),
    '- Net received: ' + inr(total.received - total.refunds),
    '- Remaining balance on active orders: ' + inr(total.outstanding),
    '- Supplier costs: ' + inr(total.supplier),
    '- Shipping costs: ' + inr(total.shipping),
    '- Fees: ' + inr(total.fees),
    '- Allocated ad costs: ' + inr(total.ads),
    '- Recorded contribution (received − refunds − recorded costs): ' + inr(total.contribution),
    '',
    'Recorded contribution is not accounting profit. It does not estimate unreported costs, taxes, overhead, or unsettled payments. Negative contribution on unpaid orders can reflect costs incurred before payment arrives.',
    '',
    '## By payment status', '', ...table(payment),
    '## By fulfillment status', '', ...table(fulfillment),
    '## Exceptions (' + exceptions.length + ' order records)', '',
    ...(exceptions.length ? exceptions.map((line) => '- ' + line) : ['None in the supplied data.']),
    '', 'Record numbers count data records from 1, not physical CSV lines. No names, contact details or order IDs are copied here.', '',
  ].join('\n')
}

async function readCsv(inboxRoot, name, signal) {
  const root = await realpath(inboxRoot)
  const candidate = join(root, name)
  if (!(await lstat(candidate)).isFile()) throw new Error('Use a regular CSV in the store inbox, not a link or folder.')
  const resolved = await realpath(candidate)
  if (relative(root, dirname(resolved)) !== '' || basename(resolved).toLowerCase() !== name.toLowerCase()) {
    throw new Error('Use a regular CSV in the store inbox, not a link or folder.')
  }
  const handle = await open(resolved, 'r')
  try {
    const st = await handle.stat()
    if (!st.isFile() || st.size > MAX_BYTES) throw new Error('Use a regular CSV no larger than 2 MiB.')
    const buffer = Buffer.alloc(MAX_BYTES + 1)
    let offset = 0
    for (;;) {
      signal?.throwIfAborted()
      const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, offset)
      offset += bytesRead
      if (offset > MAX_BYTES) throw new Error('Use a CSV no larger than 2 MiB.')
      if (!bytesRead) break
    }
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, offset)) }
    catch { throw new Error('Save the CSV with UTF-8 encoding.') }
  } finally { await handle.close() }
}

export function createStoreAudit({ enabled = false, inboxRoot = join(homedir(), 'JARVIS', 'store-inbox'),
  reportsRoot = join(homedir(), 'JARVIS', 'store-reports') } = {}) {
  return async (intent, signal) => {
    if (!enabled) return { answer: 'Open Start-JARVIS-Desktop.cmd to run the local store audit.' }
    const help = { answer: 'Say "store template" first. Fill a copy, save it in the store inbox, then say "store audit orders.csv". Use INR totals per order and leave customer data out.' }
    if (intent?.op === 'help') return help
    signal?.throwIfAborted()
    if (intent?.op === 'template') {
      await mkdir(inboxRoot, { recursive: true })
      const path = join(inboxRoot, 'orders-template.csv')
      signal?.throwIfAborted()
      try { await writeFile(path, COLUMNS.join(',') + '\r\n', { flag: 'wx' }) }
      catch (error) {
        if (error.code !== 'EEXIST') return { answer: 'The template could not be saved in the store inbox.' }
        if (!(await lstat(path).catch(() => null))?.isFile()) return { answer: 'A non-file already uses the template name; it was not changed.' }
      }
      return { answer: 'Blank CSV template ready. Make a copy named orders.csv, enter your data, then run the audit.',
        panel: panel('STORE CSV TEMPLATE', [
          path, 'One row per order. Date: YYYY-MM-DD. Use INR amounts, including explicit 0 for no cost.',
          'Payment: unpaid / partial / paid. Fulfillment: pending / fulfilled / cancelled / returned.',
          'Enter gross receipts before refunds. Do not include customer names, contact details, or addresses.',
        ]) }
    }
    if (intent?.op !== 'audit' || !safeName(intent.name)) return help
    let audited
    try { audited = audit(await readCsv(inboxRoot, intent.name, signal)) }
    catch (error) {
      signal?.throwIfAborted()
      if (error.code === 'ENOENT') return { answer: 'That CSV was not found in the store inbox. Say "store template" to see the folder.' }
      return { answer: 'Audit stopped. ' + (error.code ? 'JARVIS could not safely read that CSV.' : error.message) }
    }
    const path = join(reportsRoot, 'order-audit-' + randomUUID() + '.md')
    try {
      await mkdir(reportsRoot, { recursive: true })
      await writeFile(path, reportOf(audited), { flag: 'wx', signal })
    } catch {
      signal?.throwIfAborted()
      return { answer: 'The CSV passed validation, but the local report could not be saved.' }
    }
    const { total, fulfillment, exceptions } = audited
    return { answer: 'Local audit saved. ' + total.count + ' order records checked, ' + fulfillment.pending.count + ' pending, and ' + exceptions.length + ' with exceptions.',
      panel: panel('STORE AUDIT', [
        'Net received: ' + inr(total.received - total.refunds), 'Recorded contribution: ' + inr(total.contribution),
        'Remaining active-order balance: ' + inr(total.outstanding), 'Local report: ' + path,
        'Not accounting profit. Nothing was ordered, refunded or sent.',
      ]) }
  }
}

export function dailyOrders(source,day){
 const result=audit(source)
 const [, ...orders]=csvRows(source)
 const current=orders.filter(row=>row[1]===day)
 const full=reportOf(result)
 if(!current.length)return {full,summary:'No orders dated '+day+'. See the full CSV audit.'}
 const subset=audit([COLUMNS,...current].map(row=>row.map(s=>'"'+s.replaceAll('"','""')+'"').join(',')).join('\n'))
 return {full,summary:day+' · '+subset.total.count+' orders · received '+inr(subset.total.received)+' · costs '+inr(subset.total.costs)+' · contribution '+inr(subset.total.contribution)+' · pending '+subset.fulfillment.pending.count}
}
