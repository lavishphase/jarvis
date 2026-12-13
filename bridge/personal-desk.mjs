import { randomUUID } from 'node:crypto'
import { lstat, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createStudyQuiz, runStudy, studyHelp, validCards, validStudyHistory, STUDY_HISTORY_LIMIT } from './study-cards.mjs'

const KINDS = ['note', 'todo', 'goal']
const LIMIT = 300
const MAX_BYTES = 1500000
const deskHelp = [
  'desk note add: My preferred edit style is clean cuts',
  'desk todo add: Revise Sale of Goods | due 2026-12-11',
  'desk goal add: Finish business law revision',
  'desk list [note|todo|goal] · desk find: KEYWORD · desk show ID',
  'desk done ID · desk reopen ID · desk remove ID',
  'desk today · desk report · desk help',
  'study help · offline flashcards and review',
].join('\n')

export function personalDeskIntent(input) {
  const text = input.trim().replace(/^(?:hey\s+)?jarvis[, :]\s*/i, '')
  if (/^study(?:$|\s+(?:help|add:|answer:|(?:due|next|stats|check|reveal|rate|plan|quiz|results|weak|week|from\s+note)(?:\s|$)))/i.test(text)) return 'study ' + (text.slice(5).trim() || 'help')
  if (/^desk\b/i.test(text)) return text.slice(4).trim() || 'help'
  const aliases = [
    [/^(?:yaad rakh(?:o|na)?|note likh(?:o)?):\s*(.*)$/i, 'note'],
    [/^(?:todo likh(?:o)?|kaam add kar(?:o)?):\s*(.*)$/i, 'todo'],
    [/^goal add kar(?:o)?:\s*(.*)$/i, 'goal'],
  ]
  for (const [pattern, kind] of aliases) {
    const match = text.match(pattern)
    if (match) return kind + ' add: ' + match[1]
  }
  if (/^(?:आज का (?:क्या अपडेट है|अपडेट क्या है|अपडेट)|daily briefing|morning briefing|aaj ke kaam|aaj ka plan|aaj ka (?:kya update hai|update kya hai|update)|what(?:'s| is) (?:the )?update for today)[?.!।]*$/i.test(text)) return 'today'
  return null
}

const dateValid = (str) => typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str)
  && Number.isFinite(Date.parse(str)) && new Date(str).toISOString().slice(0, 10) === str
const dateLocal = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  .map((part, i) => String(part).padStart(i === 0 ? 4 : 2, '0')).join('-')
const answer = (text) => ({ answer: text })
const snap = (r) => r.text.replace(/\s+/g, ' ').slice(0, 92)
const line = (r) => `[${r.id}] ${r.kind} ${r.done ? '✓ ' : ''}${snap(r)}${r.due ? ' · due ' + r.due : ''}`
const rows = (items, empty) => items.length
  ? items.slice(0, 15).map(line).join('\n') + (items.length > 15 ? `\nShowing 15 of ${items.length}. Use desk find: KEYWORD to narrow.` : '')
  : empty

function validState(state) {
  if (state?.version !== 1 || !Array.isArray(state.items) || state.items.length > LIMIT
    || ('cards' in state && !validCards(state.cards, dateValid))
    || ('studyHistory' in state && !validStudyHistory(state.studyHistory, dateValid))) return false
  const ids = new Set()
  return state.items.every((r) => {
    if (!r || typeof r.id !== 'string' || !/^[0-9a-f]{8}$/.test(r.id) || ids.has(r.id)
      || !KINDS.includes(r.kind) || typeof r.text !== 'string' || !r.text.trim() || r.text.length > 2000
      || !(r.due === null || (r.kind !== 'note' && dateValid(r.due)))
      || typeof r.done !== 'boolean' || !(r.completedOn === null || dateValid(r.completedOn))
      || r.done !== (r.completedOn !== null) || (r.kind === 'note' && r.done)) return false
    ids.add(r.id)
    return true
  })
}

export function createPersonalDesk({ root = join(homedir(), 'JARVIS', 'personal-desk'), clock = () => new Date() } = {}) {
  const file = join(root, 'desk.json')
  let queue = Promise.resolve()
  let pending = 0
  let completedAttempts
  const quiz = createStudyQuiz({ onComplete: (attempts) => { completedAttempts = attempts } })
  async function load() {
    await mkdir(root, { recursive: true, mode: 0o700 })
    if (!(await lstat(root)).isDirectory()) throw new Error('Unsupported desk directory')
    let stat
    try { stat = await lstat(file) } catch (error) {
      if (error.code === 'ENOENT') return { version: 1, items: [] }
      throw error
    }
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > MAX_BYTES) throw new Error('Unsupported desk file')
    const raw = await readFile(file, 'utf8')
    const state = JSON.parse(raw)
    if (!validState(state)) throw new Error('Invalid desk data')
    return state
  }
  async function save(state, signal) {
    const temp = join(root, randomUUID() + '.tmp')
    try {
      const payload = JSON.stringify(state, null, 2) + '\n'
      if (Buffer.byteLength(payload) > MAX_BYTES) throw new Error('Desk size limit')
      await writeFile(temp, payload, { flag: 'wx', mode: 0o600 })
      signal.throwIfAborted()
      await rename(temp, file)
    } finally { await rm(temp, { force: true }).catch(() => {}) }
  }

  const execute = async (cmd, signal) => {
    const study = cmd.match(/^study\s+([\s\S]+)$/i)
    if (study) {
      if (/^help$/i.test(study[1])) return answer(studyHelp)
      const state = await load()
      signal.throwIfAborted()
      if (/^(?:quiz(?:\s|$)|answer:)/i.test(study[1])) {
        completedAttempts = undefined
        const message = quiz(study[1], state.cards ?? [])
        if (completedAttempts) {
          state.studyHistory = [...(state.studyHistory ?? []), { date: dateLocal(clock()), attempts: completedAttempts }]
            .slice(-STUDY_HISTORY_LIMIT)
          await save(state, signal)
        }
        return answer(message)
      }
      const result = runStudy(study[1], state, clock, (records) => {
        let id
        do { id = randomUUID().slice(0, 8) } while (records.some((card) => card.id === id))
        return id
      })
      if (result.changed) await save(state, signal)
      return answer(result.text)
    }
    if (cmd.toLowerCase() === 'help') return answer(deskHelp)
    const add = cmd.match(/^(note|todo|goal)\s+add:\s*([\s\S]+)$/i)
    const list = cmd.match(/^list(?:\s+(note|todo|goal))?$/i)
    const find = cmd.match(/^find:\s*(.{1,120})$/i)
    const item = cmd.match(/^(show|done|reopen|remove)\s+([0-9a-f]{8})$/i)
    const report = /^(today|report)$/i.test(cmd)
    if (!add && !list && !find && !item && !report) return answer('Unknown desk command.\n' + deskHelp)
    const state = await load()
    const { items } = state
    signal.throwIfAborted()
    const today = dateLocal(clock())
    if (add) {
      const kind = add[1].toLowerCase()
      const suffix = kind === 'note' ? null : add[2].match(/\s+\|\s*due\s+([^\s]+)\s*$/i)
      if (suffix && !dateValid(suffix[1])) return answer('Use a real due date in YYYY-MM-DD format.')
      const text = (suffix ? add[2].slice(0, suffix.index) : add[2]).trim()
      if (!text || text.length > 2000) return answer('Use 1–2,000 characters.')
      if (items.length >= LIMIT) return answer('Desk is full (300 entries). Remove an item before adding another.')
      let id
      do { id = randomUUID().slice(0, 8) } while (items.some((r) => r.id === id))
      const row = { id, kind, text, due: suffix?.[1] ?? null, done: false, completedOn: null }
      items.unshift(row)
      await save(state, signal)
      return answer('Saved locally.\n' + line(row))
    }
    if (list || find) {
      const results = list
        ? items.filter((r) => !list[1] || r.kind === list[1].toLowerCase())
        : items.filter((r) => r.text.toLowerCase().includes(find[1].trim().toLowerCase()))
      return answer(rows(results, 'No matching desk entries.'))
    }
    if (report) {
      const open = items.filter((r) => r.kind !== 'note' && !r.done)
      const sorted = open.filter((r) => r.due && r.due <= today).sort((a, b) => a.due.localeCompare(b.due))
      if (cmd.toLowerCase() === 'today') return answer(`Due today or overdue (${today}):\n` + rows(sorted, 'Nothing due. Use desk list todo for other tasks.'))
      const counts = KINDS.map((k) => `${k}: ${items.filter((r) => r.kind === k).length}`).join(' · ')
      return answer(`Desk report (${today})\n${counts}\nOpen tasks/goals: ${open.length} · Due or overdue: ${sorted.length} · Completed today: ${items.filter((r) => r.completedOn === today).length}`)
    }
    const op = item[1].toLowerCase()
    const entry = items.find((r) => r.id === item[2].toLowerCase())
    if (!entry) return answer('No entry with that ID.')
    if (op === 'show') return answer(`[${entry.id}] ${entry.kind}${entry.done ? ' ✓' : ''}${entry.due ? ' · due ' + entry.due : ''}\n${entry.text}`)
    if (op === 'remove') items.splice(items.indexOf(entry), 1)
    else {
      if (entry.kind === 'note') return answer('Notes cannot be marked done or reopened.')
      entry.done = op === 'done'
      entry.completedOn = entry.done ? entry.completedOn ?? today : null
    }
    await save(state, signal)
    return answer(op === 'remove' ? 'Removed entry ' + entry.id + '.' : 'Updated locally.\n' + line(entry))
  }
  return async (cmd, signal = new AbortController().signal) => {
    if (pending >= 16) return answer('Desk is busy. Try again in a moment.')
    pending++
    const job = queue.then(() => {
      signal.throwIfAborted()
      return execute(cmd, signal)
    })
    queue = job.catch(() => {})
    try { return await job }
    catch (error) {
      if (signal.aborted) throw error
      return answer('Could not open or save your local desk. Check the desktop bridge permissions and desk.json; existing entries were not reset.')
    } finally { pending-- }
  }
}
