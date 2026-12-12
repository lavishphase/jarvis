import { recipes, runFlow, compileFlow } from './flows.mjs'
import { samples, reports } from './batch.mjs'
import { tools } from './toolkit.mjs'
export function setupStudio(selected) {
  const $ = (id) => document.getElementById(id)
  const spec = $('spec'),
    src = $('source'),
    menu = $('preset'),
    status = $('flow-status'),
    out = $('flow-out')
  const saved = new Set()
  const key = 'jarvis.flow.steps.v1'
  try {
    for (const s of JSON.parse(localStorage.getItem(key) || '[]').slice(0, 40)) {
      compileFlow(s)
      saved.add(s)
    }
  } catch {}
  function render() {
    menu.replaceChildren(new Option('Custom workflow', 'custom'))
    recipes.forEach(([name], i) => menu.add(new Option(name, String(i))))
    for (const s of saved) menu.add(new Option('Saved · ' + s, s))
  }
  for (const name of tools.keys()) $('tool-names').append(new Option(name, name))
  let version = 0
  function reset() {
    version++
    out.textContent = 'Ready to run'
    status.textContent = $('flow-trace').textContent = ''
    $('save-output').disabled = $('reuse').disabled = true
    $('delete-flow').disabled = !saved.has(spec.value.trim())
  }
  menu.onchange = () => {
    const t = recipes[Number(menu.value)]
    if (t) {
      spec.value = t[1]
      src.value = t[2]
      $('file').value = ''
    } else spec.value = menu.value === 'custom' ? '' : menu.value
    reset()
  }
  spec.oninput = () => {
    menu.value = 'custom'
    reset()
  }
  src.oninput = () => {
    $('file').value = ''
    reset()
  }
  $('append').onclick = () => {
    spec.value = spec.value.trim() ? spec.value.trim() + ' > ' + selected() : selected()
    spec.oninput()
  }
  function persist(remove) {
    const s = spec.value.trim()
    try {
      compileFlow(s)
      if (remove) saved.delete(s)
      else {
        if (saved.size >= 40) throw Error('Remove a saved workflow first.')
        saved.add(s)
      }
      render()
      menu.value = remove ? 'custom' : s
      reset()
      localStorage.setItem(key, JSON.stringify([...saved]))
      status.textContent = remove ? 'Removed' : 'Saved steps only'
    } catch (e) {
      status.textContent = e.message
    }
  }
  $('save-flow').onclick = () => persist(false)
  $('delete-flow').onclick = () => persist(true)
  $('file').onchange = async () => {
    const file = $('file').files[0]
    if (!file) return
    reset()
    src.value = ''
    const id = version
    try {
      if (file.size > 30000) throw Error()
      const text = await file.text()
      if (text.length > 7500 || text.includes('\0')) throw Error()
      if (version === id) src.value = text
    } catch {
      if (version === id) status.textContent = 'Use a text file up to 7500 characters.'
    }
  }
  $('flow-run').onclick = () => {
    reset()
    try {
      const { result, trace, calls } = runFlow(spec.value, src.value)
      out.textContent = result
      $('flow-trace').textContent =
        calls +
        ' calls · ' +
        trace.map((t) => t.names.join(' + ') + ' (' + t.characters + ' chars)').join(' → ')
      $('save-output').disabled = false
      $('reuse').disabled = result.length > 7500
    } catch (e) {
      out.textContent = e.message
    }
  }
  $('reuse').onclick = () => {
    src.value = out.textContent
    src.oninput()
  }
  $('save-output').onclick = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([out.textContent], { type: 'text/plain' }))
    const last = spec.value.trim().split('>').pop().trim()
    const ext =
      new Map([
        ['srt-draft', 'srt'],
        ['srt-to-vtt', 'vtt'],
        ['json-lines', 'jsonl'],
        ['tsv-json', 'json'],
        ['tsv-csv', 'csv'],
        ['tsv-markdown', 'md'],
      ]).get(last) || 'txt'
    a.download = 'jarvis-result.' + ext
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  }
  const metric = $('metric'),
    analysis = $('analysis')
  const examples = new Map()
  function pickMetric() {
    const t = tools.get(metric.value)
    $('format').textContent =
      'Row format · ' + t.hint + ' · Use matching units in every row. Samples only illustrate syntax.'
    const series = [...examples.get(t.name).keys()].join(' ')
    const options = reports.filter((r) => {
      try {
        runFlow(r.name, series)
        return true
      } catch {
        return false
      }
    })
    analysis.replaceChildren(...options.map((r) => new Option(r.name, r.name)))
  }
  $('builder').ontoggle = () => {
    if (!$('builder').open || examples.size) return
    for (const t of [...tools.values()].sort((a, b) => a.name.localeCompare(b.name))) {
      const rows = samples(t)
      if (rows) {
        examples.set(t.name, rows)
        metric.add(new Option(t.name, t.name))
      }
    }
    metric.value = 'order-profit'
    pickMetric()
  }
  metric.onchange = pickMetric
  $('build').onclick = () => {
    spec.value = 'each ' + metric.value + ' > ' + analysis.value
    src.value = [...examples.get(metric.value).values()].join('\n')
    $('file').value = ''
    $('builder').open = false
    spec.oninput()
  }
  render()
  menu.value = '0'
  menu.onchange()
}
