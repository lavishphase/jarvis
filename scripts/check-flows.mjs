import { tools, execute } from '../public/toolkit.mjs'
import { runFlow } from '../public/flows.mjs'
import assert from 'node:assert/strict'

// Generate distinct numeric rows from each tool's example and compare the
// combined batch result to directly calling the component functions.
import { samples, reports } from '../public/batch.mjs'
let passed = 0,
  sources = 0
for (const t of tools.values()) {
  const rows = samples(t)
  if (!rows) continue
  sources++
  const input = [...rows.values()].join('\n')
  const series = [...rows.keys()].join(' ')
  for (const r of reports) {
    let expected
    try {
      expected = execute(r.name, series)
    } catch {
      continue
    }
    const spec = 'each ' + t.name + ' > ' + r.name
    assert.equal(runFlow(spec, input).result, expected, spec)
    passed++
  }
}
console.log({ sources, reports: reports.length, passed })
