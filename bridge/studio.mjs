import { homedir } from 'node:os'
import { join } from 'node:path'
import { mkdir, mkdtemp, lstat, readFile, writeFile, readdir, realpath, rename, rm } from 'node:fs/promises'
import { planMontage, renderMontage, runMedia } from './montage.mjs'
import { renderGraphicReel } from './graphic-reel.mjs'
import { readTable, codEstimate } from '../shared/service-analysis.mjs'

const columns = 'sku,title,feature,supplier,price,cost,shipping,return_shipping,fee,ads,rto_percent'
export const sample =
  columns +
  '\nBAG1,Canvas tote,Inside zip pocket,Sample A,799,300,65,55,25,100,20\nBAG1,Canvas tote,Inside zip pocket,Sample B,799,330,50,45,25,100,20\n'
const escape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const csv = (rows) =>
  rows.map((row) => row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(',')).join('\r\n') +
  '\r\n'

export function catalogue(source) {
  const { headers, records } = readTable(source)
  if (
    headers.map((h) => h.toLowerCase()).join(',') !== columns ||
    headers.length !== 11 ||
    records.length > 500
  )
    throw Error('Use products.csv template headers and up to 500 supplier quotes.')
  const best = new Map()
  const quotes = records.map(([sku, title, feature, supplier, ...values], i) => {
    const key = sku.toUpperCase()
    if (
      !/^[a-z0-9][a-z0-9-]{0,31}$/i.test(sku) ||
      title.length > 55 ||
      feature.length > 78 ||
      supplier.length > 64 ||
      [title, feature, supplier].some((v) => !v || /^[=+@-]|[<>\p{Cc}\p{Cf}{}\\]/u.test(v)) ||
      !values.every((v) => /^\d{1,8}(?:\.\d{1,2})?$/.test(v)) ||
      Number(values[0]) <= 0
    )
      throw Error('Check plain text, SKU and amounts in products.csv row ' + (i + 2))
    const nums = values.map(Number)
    const { expected, breakEven } = codEstimate(nums)
    const item = { sku: key, title, feature, supplier, price: nums[0], expected, breakEven }
    const prior = best.get(key)
    if (prior && (prior.price !== item.price || prior.title !== title || prior.feature !== feature))
      throw Error('Use the same title, feature and selling price for each SKU.')
    if (!prior || expected > prior.expected) best.set(key, item)
    return item
  })
  const products = [...best.values()]
  return {
    quotes,
    products,
    files: {
      'suppliers.csv': csv([
        ['SKU', 'Supplier', 'Expected contribution INR', 'Break-even ad spend INR', 'Top estimate', 'Review'],
        ...quotes.map((p) => [
          p.sku,
          p.supplier,
          p.expected,
          p.breakEven,
          best.get(p.sku) === p ? 'yes' : 'no',
          p.expected <= 0 ? 'Non-positive' : 'Verify sample and delivery',
        ]),
      ]),
      'shopify-draft.csv': csv([
        [
          'Title',
          'URL handle',
          'Description',
          'Published on online store',
          'Status',
          'Option1 name',
          'Option1 value',
          'SKU',
          'Price',
        ],
        ...products.map((p) => [
          p.title,
          'jarvis-' + p.sku.toLowerCase(),
          escape(p.feature),
          'false',
          'draft',
          'Title',
          'Default Title',
          p.sku,
          p.price,
        ]),
      ]),
      'woocommerce-draft.csv': csv([
        ['Type', 'SKU', 'Name', 'Published', 'Description', 'Regular price'],
        ...products.map((p) => ['simple', p.sku, p.title, -1, escape(p.feature), p.price]),
      ]),
      'captions.txt': products
        .map((p) => p.title + ' • ₹' + p.price + '\n' + p.feature + '\nMessage us to confirm availability.')
        .join('\n\n'),
      'catalogue.html':
        '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Catalogue preview</title><style>body{background:#061324;color:#ecf6ff;font:18px/1.5 system-ui;margin:6vw}main{display:grid;gap:18px;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr))}article{padding:24px;background:#102744;border-radius:16px}b{color:#7ce5ff}</style><h1>Catalogue preview</h1><main>' +
        products
          .map(
            (p) =>
              '<article><small>' +
              p.sku +
              '</small><h2>' +
              escape(p.title) +
              '</h2><p>' +
              escape(p.feature) +
              '</p><b>₹' +
              p.price +
              '</b></article>',
          )
          .join('') +
        '</main>',
    },
  }
}

export function studioIntent(text) {
  const s = text
    .trim()
    .replace(/^(?:hey )?jarvis[, ]+/i, '')
    .replace(/[.!?।]+$/, '')
    .toLowerCase()
  if (/^(studio setup|studio template)$/.test(s)) return 'setup'
  if (/^(dropshipping pack|store pack|dropshipping (?:pack )?bana (?:do|de))$/.test(s)) return 'store'
  if (
    /^(final video|final video bana (?:do|de)|video bana (?:do|de)|studio render|product reel bana (?:do|de))$/.test(
      s,
    )
  )
    return 'render'
  if (s === 'studio demo') return 'demo'
  return null
}

async function folder(parent, name) {
  const path = join(parent, name)
  await mkdir(path).catch((e) => {
    if (e.code !== 'EEXIST') throw e
  })
  const info = await lstat(path)
  if (!info.isDirectory() || info.isSymbolicLink() || (await realpath(path)) !== path)
    throw Error('Use a real local Studio folder.')
  return path
}
async function file(path, max) {
  const info = await lstat(path)
  if (!info.isFile() || info.nlink !== 1 || info.size > max || (await realpath(path)) !== path)
    throw Error('Use unlinked local Studio files within size limits.')
  return path
}
const save = (dir, name, value) => writeFile(join(dir, name), value, { flag: 'wx' })
const stamp = (s) => new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace('.', ',')
function timeline(width, height, clips) {
  const producers = clips.map(
    ({ name }, i) =>
      '<producer id="clip' +
      i +
      '"><property name="resource">' +
      escape(name) +
      '</property><property name="mlt_service">avformat</property></producer>',
  )
  const entries = clips.map(
    ({ duration }, i) =>
      '<entry producer="clip' + i + '" in="0" out="' + Math.max(0, Math.round(duration * 30) - 1) + '"/>',
  )
  return (
    '<mlt><profile width="' +
    width +
    '" height="' +
    height +
    '" progressive="1" sample_aspect_num="1" sample_aspect_den="1" display_aspect_num="' +
    width +
    '" display_aspect_den="' +
    height +
    '" frame_rate_num="30" frame_rate_den="1"/>' +
    producers.join('') +
    '<playlist id="track">' +
    entries.join('') +
    '</playlist><tractor><track producer="track"/></tractor></mlt>'
  )
}

export function createStudio(home = homedir()) {
  let busy = false
  return async function studio(action, signal = new AbortController().signal) {
    if (busy) return { answer: 'Studio is already exporting. Wait for it to finish.' }
    busy = true
    let work
    try {
      const root = await folder(await realpath(home), 'JARVIS-Studio')
      const input = await folder(root, 'Input')
      await save(root, 'products-example.csv', sample).catch((e) => {
        if (e.code !== 'EEXIST') throw e
      })
      if (action === 'setup')
        return { path: input, answer: 'Studio ready. Put clips or products.csv in ' + input }
      const demo = action === 'demo'
      const names = demo ? [] : await readdir(input)
      const source = demo
        ? sample
        : names.includes('products.csv')
          ? await readFile(await file(join(input, 'products.csv'), 500000), 'utf8')
          : null
      const data = source === null ? null : catalogue(source)
      const p = data?.products[0]
      const clips = names.filter((n) => /\.(mp4|mov|mkv|webm|m4v)$/i.test(n))
      if ((action === 'store' && !data) || (!clips.length && !p))
        throw Error(
          'Add ' +
            (action === 'store' ? 'products.csv' : 'clips or products.csv') +
            ' in ' +
            input +
            '. See products-example.csv in the parent folder.',
        )
      work = await mkdtemp(join(root, '.working-'))
      if (data) for (const [name, content] of Object.entries(data.files)) await save(work, name, content)
      if (action !== 'store') {
        let output, width, height, duration, lines
        if (clips.length) {
          for (const name of [
            ...clips,
            ...names.filter((n) => /^(edit\.json|music\.(mp3|wav|m4a)|logo\.png|captions\.srt)$/i.test(n)),
          ])
            await file(join(input, name), 1024 ** 3)
          const plan = await planMontage(
            { root, project: 'Input', seconds: 30, orientation: 'vertical', style: 'dynamic' },
            signal,
          )
          if (plan.clips.length !== clips.length && !names.includes('edit.json'))
            throw Error('Rename clips with simple letters, numbers, spaces or hyphens.')
          await save(
            work,
            'rough-cut.mlt',
            timeline(
              1080,
              1920,
              plan.clips.map((c) => ({ name: '../Input/' + c.name, duration: c.duration })),
            ),
          )
          if (plan.hook === 'Input') plan.hook = p?.title || ''
          if (plan.end === 'Input') plan.end = p ? 'INR ' + p.price + ' • Message for details' : ''
          if (p && !plan.captions.length && plan.duration > 4)
            plan.captions = [{ start: 2, end: Math.min(6, plan.duration - 1.4), text: p.feature }]
          lines = plan.captions
            .map((c) => [c.start, Math.min(c.end, plan.duration), c.text.replaceAll('\\N', '\n')])
            .filter(([a, b]) => a < b)
          ;({ output, width, height, duration } = await renderMontage(plan, {
            root: work,
            preview: false,
            signal,
          }))
        } else {
          const scenes = [p.title, p.feature, 'INR ' + p.price, 'Message for availability']
          ;({ output } = await renderGraphicReel({ scenes, root: work, signal }))
          width = 720
          height = 1280
          duration = 12
          lines = scenes.map((text, i) => [3 * i, 3 * i + 3, text])
        }
        await rename(output, join(work, 'final.mp4'))
        if (lines.length)
          await save(
            work,
            'captions.srt',
            lines
              .map(([a, b, t], i) => i + 1 + '\n' + stamp(a) + ' --> ' + stamp(b) + '\n' + t + '\n')
              .join('\n'),
          )
        await save(work, 'edit.mlt', timeline(width, height, [{ name: 'final.mp4', duration }]))
        await runMedia(
          'ffmpeg',
          [
            '-nostdin',
            '-v',
            'error',
            '-n',
            '-ss',
            String(Math.min(1, duration / 2)),
            '-i',
            'final.mp4',
            '-frames:v',
            '1',
            '-q:v',
            '2',
            'cover.jpg',
          ],
          { cwd: work, signal },
        )
        for (const name of ['final.mp4', 'cover.jpg'])
          if (!(await lstat(join(work, name))).size) throw Error('Missing media output.')
      }
      signal.throwIfAborted()
      const path = join(root, (demo ? 'Demo-' : 'Export-') + work.slice(-6))
      await rename(work, path)
      work = null
      const result =
        action === 'store'
          ? 'Store drafts'
          : data
            ? 'Final MP4, cover and store drafts'
            : 'Final MP4 and cover'
      return {
        path,
        answer:
          result +
          ' ready in ' +
          path +
          (p ? ' • ' + p.sku + ' estimated contribution ₹' + p.expected + ' per shipment.' : ''),
      }
    } finally {
      if (work) await rm(work, { recursive: true, force: true }).catch(() => {})
      busy = false
    }
  }
}
