import { flowCommand } from '../public/flows.mjs'
import { tools, execute } from '../public/toolkit.mjs'
// Match the longest spoken name first. A colon still allows an exact short name.
const spokenTools = [...tools.keys()]
  .sort((a, b) => b.length - a.length)
  .map((name) => ({
    name,
    pattern: new RegExp('^' + name.split('-').join('[-\\s]+') + '(?=[:\\s]|$)', 'i'),
  }))
export function toolCommand(text) {
  const q = text.trim().replace(/^(?:hey )?jarvis[,: ]+\s*/i, '')
  const flow = flowCommand(q)
  if (flow !== null) return flow
  if (!/^(?:tools?(?:\s|$)|hisaab karo |tool chalao |हिसाब करो |टूल चलाओ )/i.test(q)) return null
  if (q.length > 7500) return 'Input too long. Open /tools.html for the dashboard.'
  if (/^tools(?:\s|$)/i.test(q)) {
    const term = q.slice(5).trim().toLowerCase().replaceAll(' ', '-')
    const hits = [...tools.values()].filter(
      (t) => t.name.includes(term) || t.group.toLowerCase().includes(term),
    )
    return (
      hits.length +
      ' matching tools. ' +
      hits
        .slice(0, 12)
        .map((t) => t.name)
        .join(', ') +
      '\nTry tool quadratic 1 -5 6 or open /tools.html.'
    )
  }
  const body = q.replace(/^(?:tool chalao|hisaab karo|हिसाब करो|टूल चलाओ|tool)\s*/i, '')
  const match = spokenTools.find((t) => t.pattern.test(body))
  if (!match) return 'Use tools to search, e.g. tools video.'
  const name = match.name
  const t = tools.get(name)
  if (!t) return 'Use tools to search, e.g. tools video.'
  let input = body.replace(match.pattern, '').replace(/^:?\s*/, '')
  if (/^[\d०-९.,+\s।?-]+$/.test(input)) {
    input = input.replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x966)).replace(/[।?]$/, '')
  }
  const help = t.hint + '\nExample: tool ' + name + ' ' + t.example
  if (!input) return help
  try {
    const result = execute(name, input)
    return result.length > 3500 ? 'Long result. Run this tool in /tools.html to copy it.' : result
  } catch {
    return 'Check input. ' + help
  }
}
