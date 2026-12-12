// Learn a small, inspectable program from examples. No generated JS or shell.
import { tools, execute } from '../public/toolkit.mjs'
import { compileFlow, runFlow, recipes } from '../public/flows.mjs'

const decimal = /^[+-]?(?:\d+\.?\d*|\.\d+)$/
const cleanNumber = (n) => Number(n.toPrecision(12))
export function applyRule(rule, input) {
  if (!input.trim() || input.length > 7500) throw Error('Provide 1–7500 characters of input.')
  if (rule.kind === 'flow') return runFlow(rule.spec, input).result
  if (rule.kind === 'wrap') return rule.before + input + rule.after
  if (rule.kind === 'linear') {
    const x = Number(input)
    if (!decimal.test(input) || !Number.isFinite(x)) throw Error('Use a decimal number.')
    const y = rule.scale * x + rule.offset
    if (!Number.isFinite(y)) throw Error('Number out of range.')
    return String(cleanNumber(y))
  }
  throw Error('Unsupported learned rule.')
}

export function describe(rule) {
  if (rule.kind === 'flow') return rule.spec
  if (rule.kind === 'wrap') return rule.before + '[input]' + rule.after
  if (rule.kind === 'linear') return 'input × ' + rule.scale + ' + (' + rule.offset + ')'
  if (rule.kind === 'reply') return 'Reply with ' + rule.text
  if (rule.kind === 'routine') return 'Review routine ' + rule.goal
  throw Error('Unknown rule.')
}

export function parsePairs(body) {
  const typed = /=>|→/.test(body)
  const pairs = body
    .split(typed ? /[;\n]/ : /\s*;\s*|\s+(?:aur|and|और)\s+|\r?\n/i)
    .map((s) => s.split(typed ? /=>|→/ : /\s+(?:to|se|banta hai|से)\s+/i).map((x) => x.trim()))
  if (
    pairs.length < 2 ||
    pairs.length > 8 ||
    pairs.some((p) => p.length !== 2 || p.some((x) => !x || x.length > 100)) ||
    new Set(pairs.map((p) => p[0])).size !== pairs.length
  )
    throw Error('Give 2–8 different inputs with results. Try train price: 2 => 25; 3 => 35; 5 => 55')
  return pairs
}
const transforms =
  'uppercase lowercase title-case sentence-case reverse-text reverse-words strip-digits strip-punctuation strip-accents normalize-spaces word-count character-count slug snake-case camel-case pascal-case constant-case initials make-hashtags mask-digits trim-lines'.split(
    ' ',
  )
export function inferRule(pairs) {
  if (pairs.every(([a, b]) => a === b)) throw Error('Give an example where the output changes.')
  const fits = (rule) =>
    pairs.every(([a, b]) => {
      try {
        return applyRule(rule, a) === b
      } catch {
        return false
      }
    })
  // Reject conflicting patterns, and use every supplied pair as a regression check.
  for (const name of tools.keys()) {
    try {
      if (execute(name, pairs[0][0], { plainLists: true }) !== pairs[0][1]) continue
    } catch {
      continue
    }
    const rule = { kind: 'flow', spec: name }
    if (fits(rule)) return rule
  }
  if (
    pairs.length >= 3 &&
    pairs.every((p) => p.every((x) => decimal.test(x) && Number.isFinite(Number(x))))
  ) {
    const [[a, b], [c, d]] = pairs.map((p) => p.map(Number))
    const scale = cleanNumber((d - b) / (c - a))
    const offset = cleanNumber(b - scale * a)
    const rule = { kind: 'linear', scale, offset }
    if (Number.isFinite(scale) && Number.isFinite(offset) && scale !== 0 && fits(rule)) return rule
  }
  const [first, output] = pairs[0]
  const pos = output.indexOf(first)
  if (pos !== -1 && !pairs.every((p) => p.every((x) => decimal.test(x)))) {
    const rule = { kind: 'wrap', before: output.slice(0, pos), after: output.slice(pos + first.length) }
    if (fits(rule)) return rule
  }
  for (const a of transforms)
    for (const b of transforms) {
      const rule = { kind: 'flow', spec: a + ' > ' + b }
      if (a !== b && fits(rule)) return rule
    }
  throw Error('No reliable match. Try clearer examples, or teach a named tool or workflow.')
}
const norm = (s) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[-_ ]+/g, ' ')
const dictionary = new Map([...tools.keys()].map((n) => [norm(n), n]))
for (const [name, spec] of recipes) dictionary.set(norm(name), spec)
for (const [label, name] of Object.entries({
  'shabd gino': 'word-count',
  'words gino': 'word-count',
  'शब्द गिनो': 'word-count',
  'count words': 'word-count',
  'count characters': 'character-count',
  'make a checklist': 'checklist',
  'duplicate hatao': 'dedupe-lines',
  'remove duplicates': 'dedupe-lines',
  'hashtags banao': 'make-hashtags',
  average: 'mean',
  total: 'sum',
  'square root': 'square-root',
  'calculate profit': 'order-profit',
  'profit nikalo': 'order-profit',
  'marks nikalo': 'exam-score',
  'title case': 'title-case',
  'capital letters': 'uppercase',
  'small letters': 'lowercase',
}))
  if (name) dictionary.set(label, name)
export function namedRule(goal) {
  const body = goal.replace(/^(?:flow|tool|workflow)\s+/i, '')
  const direct = dictionary.get(norm(body))
  const spec =
    direct ??
    body
      .split(/\s*(?:>| फिर | phir | then )\s*/i)
      .map((s) => dictionary.get(norm(s)) ?? s)
      .join(' > ')
  try {
    compileFlow(spec)
    return { kind: 'flow', spec }
  } catch {
    return null
  }
}
// Optional local model may propose registry names only. Give it no examples,
// stored lessons, shell, files, or desktop actions.
export async function proposeFlow(goal, reply, signal) {
  const direct = namedRule(goal)
  if (direct) {
    const first = compileFlow(direct.spec)[0]
    const sample = tools.get(first.names[0]).example
    runFlow(direct.spec, sample)
    return direct
  }
  if (!reply)
    throw Error(
      'I need examples. Try train name: input => output; another => result. Local model suggestions are available in Offline mode.',
    )
  const words = new Set(norm(goal).split(/\s+/))
  const choices = [...tools.values()]
    .map((t) => ({
      name: t.name,
      score: norm(t.name + ' ' + t.group + ' ' + t.hint)
        .split(/\s+/)
        .filter((x) => words.has(x)).length,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 90)
    .map((t) => t.name)
  const allowed = new Set([...choices, ...transforms])
  const prompt =
    'Choose up to four tool names in input-to-output order for this request. Only use names from this list. Return only a JSON array of names or [] if unsupported. ' +
    [...allowed].join(', ') +
    '\nRequest: ' +
    JSON.stringify(goal)
  let feedback = ''
  for (let attempt = 0; attempt < 2; attempt++) {
    const { answer } = await reply([{ role: 'user', content: prompt + feedback }], signal)
    signal.throwIfAborted()
    let names
    try {
      names = JSON.parse(answer.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ''))
    } catch {}
    if (Array.isArray(names) && names.length === 0) break
    if (!Array.isArray(names) || names.length > 4 || names.some((x) => !allowed.has(x))) {
      feedback = '\nPrevious result was invalid. Return only a JSON array of listed names, or [].'
      continue
    }
    const spec = names.join(' > ')
    try {
      runFlow(spec, tools.get(names[0]).example)
      return { kind: 'flow', spec }
    } catch {
      feedback =
        '\nThe previous sequence ' + spec + ' failed its sample run. Use compatible tools or return [].'
    }
  }
  throw Error('No supported workflow found. Teach me with examples.')
}
