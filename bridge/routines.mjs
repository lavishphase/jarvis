import { compileFlow } from '../public/flows.mjs'

// Parse only user-entered routines. Keep this grammar separate from AI-generated plans.
export function parseRoutine(goal, validate) {
  const items = goal.split(';;').map((s) => s.trim())
  if (items.length > 6 || !goal || goal.length > 1800)
    throw Error('Use one to six routine steps, up to 1800 characters.')
  const steps = items.map((item) => {
    const match = item.match(/^(app|khol|site|audit|reel|file)\s+(.+)$/i)
    if (!match) throw Error('Use routine: app Calculator ;; file scores.txt | each exam-score > mean')
    const [, verb, body] = match
    function checked(step) {
      return validate({ steps: [step], unsupported: [] }, item).steps[0]
    }
    switch (verb.toLowerCase()) {
      case 'app':
      case 'khol':
        return checked({ action: 'open_app', name: body.trim() })
      case 'site':
        return checked({ action: 'open_website', url: body.trim() })
      case 'audit':
        return checked({ action: 'audit_store', file: body.trim() })
      case 'reel':
        return checked({ action: 'make_reel', scenes: body.split('|').map((t) => t.trim()) })
      case 'file': {
        const parts = body.split('|').map((s) => s.trim())
        if (parts.length !== 2) throw Error('Use file notes.txt | trim-lines > checklist')
        const [file, spec] = parts
        checked({ action: 'read_file', file })
        compileFlow(spec)
        return { action: 'process_file', file, spec }
      }
    }
  })
  return { steps, unsupported: [] }
}
