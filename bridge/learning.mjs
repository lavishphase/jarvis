import { personalDeskIntent } from './personal-desk.mjs'
import { randomUUID } from 'node:crypto'
import { mkdir, lstat, readFile, writeFile, rename, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { compileFlow } from '../public/flows.mjs'
import { applyRule, describe, inferRule, namedRule, parsePairs, proposeFlow } from './learn-pattern.mjs'
import { parseRoutine } from './routines.mjs'
import { validateTaskPlan } from './task-workbench.mjs'

const help =
  'Say “seekho marks matlab exam score”, then “skill marks 40 10 4 1”. Or “train price example 2 se 25 aur 3 se 35 aur 10 se 105”. Say “my skills” for the list.'
const prefix =
  /^(?:teach|train|seekho|sikho|सीखो|learn skill|khud seekho|खुद सीखो|jab (?:main|mai|mein) (?:bolu|bolun|kahu|kahun)|जब मैं बोलूं|जब मैं बोलूँ|my skills|meri skills|skills help|skill|forget skill|bhool jao|remove skill|save skill|cancel skill|show skill|test skill)(?:$|[\s:])/i
function strip(s) {
  return s
    .trim()
    .replace(/^(?:(?:hey )?jarvis|जार्विस)[,\s:]+/i, '')
    .trim()
}
export function learningIntent(text) {
  return prefix.test(strip(text))
}
const key = (s) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.?!।]+$/, '')
function validName(s) {
  return (
    typeof s === 'string' &&
    s === key(s) &&
    /^[\p{L}\p{N}][\p{L}\p{N}\p{M} _-]{0,59}$/u.test(s) &&
    !prefix.test(s) &&
    personalDeskIntent(s) === null &&
    !/^(?:task|desk|routine|flow|tools?|open|stop|cancel|confirm|approve|delete|pay|send|publish|desktop|video|edit|youtube|instagram|jarvis)(?:\s|$)/i.test(
      s,
    )
  )
}
function validate(rule) {
  const safe = (v, n) => typeof v === 'string' && v.length <= n && !/[\p{Cc}]/u.test(v)
  if (rule?.kind === 'reply' && safe(rule.text, 500) && rule.text.trim()) return
  if (rule?.kind === 'linear' && Number.isFinite(rule.scale) && Number.isFinite(rule.offset)) return
  if (rule?.kind === 'wrap' && safe(rule.before, 100) && safe(rule.after, 100)) return
  if (rule?.kind === 'flow') {
    compileFlow(rule.spec)
    return
  }
  if (rule?.kind === 'routine' && safe(rule.goal, 1200) && !/[?@]/.test(rule.goal)) {
    parseRoutine(rule.goal, validateTaskPlan)
    return
  }
  throw Error('Unsupported lesson. Use a short reply, a tool, examples, or a reviewed routine.')
}
function lesson(text) {
  const trigger =
    /^(?:jab (?:main|mai|mein) (?:bolu|bolun|kahu|kahun)|जब मैं बोलूं|जब मैं बोलूँ)\s+(.+?)[, ]+(?:tab|to|toh|then|तब|तो)\s+(.+)$/i.exec(
      text,
    )
  if (trigger) return { name: key(trigger[1]), goal: trigger[2] }
  const pair =
    /^(?:teach|seekho|sikho|सीखो|learn skill|khud seekho|खुद सीखो|train)\s+(.+?)\s*(=>|:|\s+(?:matlab|means|मतलब|example|examples|उदाहरण)\s+)\s*([\s\S]+)$/i.exec(
      text,
    )
  if (!pair) {
    const auto = /^(?:khud seekho|खुद सीखो)\s+(.+)$/i.exec(text)
    return auto ? { name: key(auto[1]), goal: auto[1], auto: true } : null
  }
  return {
    name: key(pair[1]),
    goal: pair[3].trim(),
    examples: /^train /i.test(text) || /example|उदाहरण/i.test(pair[2]),
    auto: /^(?:khud|खुद)/i.test(text),
  }
}
function explicitRule(goal) {
  const reply = /^(?:say|bolo|reply|बोलो)\s+(.+)$/i.exec(goal)
  if (reply) return { kind: 'reply', text: reply[1] }
  if (/^routine[: ]/i.test(goal)) return { kind: 'routine', goal: goal.replace(/^routine[: ]+\s*/i, '') }
  const app = /^(?:open|app|khol)\s+(.+)$/i.exec(goal) ?? /^(.+) (?:kholo|khol do|खोलो)$/i.exec(goal)
  if (app)
    return {
      kind: 'routine',
      goal: 'app ' + app[1].replace(/^कैलकुलेटर$/, 'Calculator').replace(/^नोटपैड$/, 'Notepad'),
    }
  return namedRule(goal)
}
export function createLearning({
  root = join(homedir(), 'JARVIS', 'learning'),
  localReply,
  clock = Date.now,
} = {}) {
  const file = join(root, 'skills.json')
  let memory,
    queue = Promise.resolve()
  async function load() {
    if (memory) return memory
    let st
    try {
      st = await lstat(root)
    } catch (e) {
      if (e.code === 'ENOENT') return (memory = new Map())
      throw e
    }
    if (!st.isDirectory()) throw Error()
    try {
      st = await lstat(file)
    } catch (e) {
      if (e.code === 'ENOENT') return (memory = new Map())
      throw e
    }
    if (!st.isFile() || st.nlink !== 1 || st.size > 1500000) throw Error()
    const data = JSON.parse(await readFile(file, 'utf8'))
    if (data.version !== 1 || !Array.isArray(data.items) || data.items.length > 1000) throw Error()
    const items = new Map()
    for (const { name, rule } of data.items) {
      if (!validName(name) || items.has(name)) throw Error()
      validate(rule)
      items.set(name, rule)
    }
    return (memory = items)
  }
  async function commit(name, rule, previous, signal) {
    const work = queue.then(async () => {
      const items = new Map(await load())
      if (items.get(name) !== previous) throw Error('This skill changed. Please review it again.')
      if (rule) {
        validate(rule)
        items.set(name, rule)
      } else items.delete(name)
      const data = JSON.stringify({
        version: 1,
        items: Array.from(items, ([name, rule]) => ({ name, rule })),
      })
      if (items.size > 1000 || Buffer.byteLength(data) > 1500000) throw Error('Learning memory full.')
      await mkdir(root, { recursive: true, mode: 0o700 })
      if (!(await lstat(root)).isDirectory()) throw Error('Unsupported learning folder.')
      const tmp = join(root, randomUUID() + '.tmp')
      try {
        await writeFile(tmp, data, { flag: 'wx', mode: 0o600 })
        signal.throwIfAborted()
        await rename(tmp, file)
        memory = items
      } finally {
        await rm(tmp, { force: true }).catch(() => {})
      }
    })
    queue = work.catch(() => {})
    return work
  }
  function forConnection(workbench) {
    let pending
    return async (text, signal = new AbortController().signal) => {
      const q = strip(text)
      const cmd = key(q)
      let items
      try {
        await queue
        items = await load()
      } catch {
        return learningIntent(q)
          ? { answer: 'Learning memory is unreadable. Your existing lessons have been preserved.' }
          : null
      }
      signal.throwIfAborted()
      if (!learningIntent(q) && !items.has(cmd)) return null
      if (/^(?:teach|train) (?:me|us|the|a|an) /i.test(q) && !lesson(q)) return null
      if (q.length > 8000) {
        pending = undefined
        return { answer: 'Shorten this lesson to 8000 characters.' }
      }
      try {
        if (pending && pending.until < clock()) pending = undefined
        if (cmd === 'cancel skill') {
          pending = undefined
          return { answer: 'Lesson cancelled.' }
        }
        if (cmd === 'save skill') {
          if (!pending) return { answer: 'No pending lesson. Teach it again.' }
          const { name, rule, previous } = pending
          pending = undefined
          await commit(name, rule, previous, signal)
          return { answer: rule ? 'Saved ' + name + '.' : 'Removed ' + name + '.' }
        }
        const list = /^(?:my skills|meri skills)(?: (.*))?$/i.exec(cmd)
        if (list) {
          const hits = [...items.keys()].filter((x) => x.includes(list[1] ?? ''))
          return {
            answer: hits.length
              ? hits.length +
                ' skills. ' +
                hits.slice(0, 30).join(', ') +
                (hits.length > 30 ? ' · Filter with my skills followed by a keyword.' : '')
              : help,
          }
        }
        const show = /^show skill (.+)$/.exec(cmd)
        if (show) return { answer: items.has(show[1]) ? describe(items.get(show[1])) : 'No matching skill.' }
        const remove = /^(?:forget skill|bhool jao|remove skill) (.+)$/.exec(cmd)
        if (remove) {
          const name = remove[1]
          pending = undefined
          if (!items.has(name)) return { answer: 'No matching skill.' }
          pending = { name, previous: items.get(name), until: clock() + 120000 }
          return { answer: 'Remove ' + name + '? Say save skill to confirm or cancel skill to keep it.' }
        }
        const example = /^test skill\s+([\s\S]+)$/i.exec(q)
        if (example) {
          if (!pending?.rule || pending.rule.kind === 'routine')
            return { answer: 'No testable lesson pending.' }
          return {
            answer:
              pending.rule.kind === 'reply'
                ? pending.rule.text
                : applyRule(pending.rule, example[1]).slice(0, 3500),
          }
        }
        if (/^(?:teach|train|seekho|sikho|सीखो|learn skill|khud seekho|खुद सीखो|jab |जब )/i.test(q))
          pending = undefined
        const teach = lesson(q.replace(/[।?!]$/, '').replace(/(?<!\d)\.$/, ''))
        if (teach) {
          const { name, goal, examples, auto } = teach
          if (!validName(name))
            return { answer: 'Pick a distinct short name with letters, numbers or spaces.' }
          if (goal.length > 1500 || /password|api[ _-]?key|private key|bot token|access token/i.test(goal))
            return { answer: 'Use a short lesson without credentials.' }
          const rule = examples
            ? inferRule(parsePairs(goal.replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x966))))
            : auto
              ? await proposeFlow(goal, localReply, signal)
              : explicitRule(goal)
          signal.throwIfAborted()
          if (!rule)
            return {
              answer:
                'I cannot perform that action yet. Try teaching input and output examples or a named tool. Nothing saved.',
            }
          validate(rule)
          const previous = items.get(name)
          if (previous || examples || auto || rule.kind === 'routine') {
            pending = { name, rule, previous, until: clock() + 120000 }
            return {
              answer:
                (previous ? 'Replace ' : 'Learn ') +
                name +
                ' using ' +
                describe(rule) +
                '? Say save skill or cancel skill.',
            }
          }
          await commit(name, rule, previous, signal)
          return { answer: 'Learned ' + name + '. ' + describe(rule) + '.' }
        }
        const request = /^skill\s+([\s\S]+)$/i.exec(q)
        if (!request && !items.has(cmd)) return { answer: help }
        let name = cmd,
          input = ''
        if (request) {
          const body = request[1].trim()
          const parts = body.split(/\s+/)
          let found = false
          for (let i = Math.min(parts.length, 30); i > 0; i--) {
            const candidate = key(parts.slice(0, i).join(' ').replace(/:$/, ''))
            if (items.has(candidate)) {
              name = candidate
              input = body.replace(/^\S+\s*/, '')
              for (let n = 1; n < i; n++) input = input.replace(/^\S+\s*/, '')
              input = input.replace(/^:\s*/, '')
              found = true
              break
            }
          }
          if (!found) return { answer: 'Unknown skill. ' + help }
        }
        const rule = items.get(name)
        if (rule.kind === 'routine') {
          if (input) return { answer: 'Routine inputs are fixed. Use the exact skill name.' }
          return workbench
            ? await workbench({ op: 'prepare', routine: true, goal: rule.goal }, signal)
            : { answer: 'Desktop routines unavailable.' }
        }
        if (rule.kind === 'reply') return { answer: rule.text }
        if (!input)
          return { answer: 'Say skill ' + name + ' followed by your input. Rule: ' + describe(rule) }
        if (rule.kind === 'linear')
          input = input.replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x966)).replace(/[।?.!]$/, '')
        const out = applyRule(rule, input.replaceAll('\\n', '\n'))
        return { answer: out.length <= 3500 ? out : 'Result too long for voice chat. Use smaller input.' }
      } catch (error) {
        signal.throwIfAborted()
        return {
          answer: error.code
            ? 'Could not save the lesson. Check your local learning folder.'
            : String(error.message).slice(0, 300),
        }
      }
    }
  }
  return { forConnection }
}
