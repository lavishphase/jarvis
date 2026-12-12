import { execute, tools } from './toolkit.mjs'
export function samples(t) {
  const rows = new Map()
  function add(s) {
    let out
    try {
      out = execute(t.name, s)
    } catch {
      return
    }
    if (out.trim() && Number.isFinite(Number(out))) rows.set(out, s)
  }
  add(t.example)
  if (!rows.size) return
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 16, 20, 25, 40, 50, 90, 100, 200, 300]) {
    add(t.example.replace(/[+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?/i, String(n)))
    if (rows.size >= 4) break
  }
  if (rows.size < 4) {
    for (const s of [
      'a',
      'abc def',
      'Quick brown fox',
      'One. Two. Three.',
      'abc\ndef',
      '123456',
      '2028-01-01',
      '2028-02-15',
      '2028-05-17',
    ])
      if (!s.includes('\n')) add(s)
  }
  if (rows.size >= 4 && [...rows.values()].every((s) => !s.includes('\n'))) return rows
}
export const reports = [...tools.values()].filter((t) => t.hint === 'numbers separated by spaces')
