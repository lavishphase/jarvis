// Only registered local transforms can run. No expressions, URLs or model calls.
import { tools, execute } from './toolkit.mjs'

export const recipes = [
  [
    'Order profit report',
    'each order-profit > sum + mean + minimum + maximum',
    '500 250 40 5 20\n800 380 60 3 15\n350 150 30 2 10',
  ],
  ['Video storage plan', 'each video-size-mb > sum + maximum', '4000 128 60\n8000 192 120\n2000 128 35'],
  ['YouTube watch report', 'each watch-hours > sum + mean + running-total', '1200 45\n2400 30\n1500 80'],
  [
    'Creator script check',
    'word-count + speech-seconds + repeated-words + extract-tags',
    'Study one topic. Review the topic tomorrow. #JEE',
  ],
  ['Subtitle draft to WebVTT', 'srt-draft > srt-to-vtt', '3 | Intro\nLearn a shortcut\nTry it yourself'],
  [
    'Clean Telegram list',
    'trim-lines > remove-empty-lines > dedupe-lines > sort-lines > number-lines',
    '  Physics\nMaths\nPhysics\n\nChemistry',
  ],
  [
    'Caption cleanup',
    'strip-links > strip-tags > normalize-spaces > sentence-case',
    'hello world! https://example.org #demo',
  ],
  [
    'Study checklist',
    'trim-lines > remove-empty-lines > dedupe-lines > checklist',
    'Physics\nMaths\nPhysics\nChemistry',
  ],
  [
    'Mock test trends',
    'each exam-score > mean + maximum + differences + moving-average-3',
    '40 10 4 1\n46 9 4 1\n50 7 4 1',
  ],
  ['Attendance plan', 'each attendance-needed', '60 90 75\n50 80 75'],
  ['Expense ledger', 'each fuel-cost > sum + running-total', '60 15 95\n120 18 96'],
  ['Referral link list', 'each telegram-link', 'DemoBot | ref_1\nDemoBot | ref_2'],
  ['Spreadsheet export', 'tsv-json > json-lines', 'name\tpoints\nSam\t4\nAvi\t7'],
  ['Palette and contrast', 'text-colour + triad-palette + analogous-palette + hex-rgb', '#18c7ed'],
  ['Article keywords', 'strip-links > lowercase > word-frequency', 'Create a plan. Follow the plan.'],
  ['Convert and total distances', 'each convert-length > sum + median', '1250 m km\n3 mi km\n250 cm km'],
  ['Calendar briefing', 'weekday + week-range + revision-dates + next-weekday', '2028-02-29'],
  ['Study card export', 'flashcard-import > json-lines', 'Capital of India? | New Delhi\n2 + 2? | 4'],
]
export function compileFlow(spec) {
  if (typeof spec !== 'string' || spec.length > 500) throw Error('Use a workflow of up to 500 characters.')
  const stages = spec
    .toLowerCase()
    .split('>')
    .map((s) => s.trim())
  if (stages.length > 12) throw Error('Maximum 12 stages.')
  return stages.map((s, i) => {
    const each = s.startsWith('each ')
    const names = (each ? s.slice(5) : s).split('+').map((x) => x.trim())
    if (
      names.length > 8 ||
      new Set(names).size !== names.length ||
      ((each || i !== stages.length - 1) && names.length !== 1)
    )
      throw Error('Use up to eight different reports at the last stage only.')
    for (const name of names)
      if (!tools.has(name)) throw Error('Unknown tool at stage ' + (i + 1) + '. Search for its exact name.')
    return { each, names }
  })
}
export function runFlow(spec, input) {
  const plan = compileFlow(spec)
  if (typeof input !== 'string' || input.length > 7500 || !input.trim())
    throw Error('Use 1–7500 characters of input.')
  const trace = []
  let calls = 0,
    value = input
  for (const [index, { each, names }] of plan.entries()) {
    const source = value
    function run(name, text, row) {
      if (++calls > 350) throw Error('Maximum 350 tool calls in one workflow.')
      try {
        const out = execute(name, text, { plainLists: true })
        if (out === '(empty)' && index < plan.length - 1) throw Error()
        return out
      } catch {
        throw Error(
          'Stage ' +
            (index + 1) +
            ' · ' +
            name +
            (row ? ' · row ' + row : '') +
            ' · expected ' +
            tools.get(name).hint,
        )
      }
    }
    if (each) {
      const rows = source.trimEnd().split(/\r?\n/)
      if (rows.length > 150) throw Error('Maximum 150 rows per batch.')
      let length = 0
      value = rows
        .map((line, i) => {
          const out = run(names[0], line, i + 1)
          if ((length += out.length + 1) > 60001) throw Error('Batch result exceeds 60000 characters.')
          return out
        })
        .join('\n')
    } else if (names.length === 1) value = run(names[0], source)
    else value = names.map((name) => name + '\n' + run(name, source)).join('\n\n')
    if (value.length > 60000) throw Error('Result exceeds 60000 characters.')
    trace.push({ stage: index + 1, names, each, characters: value.length })
  }
  return { result: value, trace, calls }
}
export function flowCommand(q) {
  if (!/^(?:flow|workflow|kaam jodo)(?:\s|:|$)/i.test(q)) return null
  const match = q.match(/^(?:flow|workflow|kaam jodo)\s+([^:]+):\s*([\s\S]+)$/i)
  if (!match)
    return 'Try flow trim-lines > dedupe-lines > checklist: Maths\\nPhysics\\nMaths or flow each exam-score > mean: 40 10 4 1\\n46 9 4 1'
  try {
    const { result } = runFlow(match[1], match[2].replaceAll('\\n', '\n'))
    return result.length <= 3500 ? result : 'Use the workflow dashboard to save this long result.'
  } catch (e) {
    return e.message
  }
}
