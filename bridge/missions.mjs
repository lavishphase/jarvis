import { previews } from './mission-preview.mjs'
import { runFlow } from '../public/flows.mjs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import { directory, regular, runPack } from './mission-packs.mjs'

const idPattern = /^[0-9a-f]{8}$/
const help =
  'Try mission demo 2000, mission dropshipping 2000, mission content Title | Feature, mission shorts 3, mission bot MyShop, mission app MyTracker, mission plan <goal>, mission list, mission status ID, mission retry ID or mission cancel ID.'
export function missionIntent(input) {
  if (input.startsWith('mission flow ') && input.length <= 18000) return { op: 'flow', args: input.slice(13) }
  const s = input
    .trim()
    .replace(/^(?:hey )?jarvis[, ]+/i, '')
    .replace(/[.!?।]+$/, '')
  const natural =
    /^(?:mujhe )?(?:ek )?dropshipping business (?:start karna hai|shuru karo|start karo)[., ]+(?:budget )?(?:₹|rs\.? *)?([\d,]+)(?: rupees)?(?: hai)?$/i.exec(
      s,
    )
  if (natural) return missionIntent('mission dropshipping ' + natural[1])
  if (!/^mission\b/i.test(s)) return null
  if (/^mission (?:list|status|control)$/i.test(s)) return { op: 'list' }
  if (/^mission dashboard$/i.test(s)) return { op: 'dashboard' }
  const control = /^mission (status|retry|cancel|preview|result) ([a-f0-9]{8})$/i.exec(s)
  if (control) return { op: control[1].toLowerCase(), id: control[2].toLowerCase() }
  if (/^mission (doctor|ceo|backup)$/i.test(s)) return missionIntent(s + ' now')
  const m =
    /^mission (?:in (\d{1,4}) (?:min|minutes?) )?(demo|dropshipping|shorts|bot|content|app|plan|doctor|ceo|search|backup|restore|broll|dub|translate|support|proposal|personality|review|vision|research)\s+(.{1,900})$/i.exec(
      s,
    )
  if (!m || Number(m[1]) > 1440) return { op: 'help' }
  const kind = m[2].toLowerCase()
  const goal = m[3].trim()
  if (kind === 'bot' && !/^[a-z0-9][a-z0-9_-]{1,39}$/i.test(goal)) return { op: 'help' }
  let budget = 0
  if (['shorts', 'dropshipping', 'demo'].includes(kind)) {
    if (!/^₹?(?:\d+|\d{1,3}(?:,\d{3})+)$/i.test(goal)) return { op: 'help' }
    budget = Number(goal.replace(/[₹,]/g, ''))
    if (budget < 1 || budget > (kind === 'shorts' ? 30 : 100000000)) return { op: 'help' }
  }
  return { op: 'start', kind, budget, goal, delay: Number(m[1] || 0) }
}

export function createMissions({ home = homedir(), execute = runPack, models } = {}) {
  const preview = previews()
  const jobs = []
  let active,
    loading,
    root,
    timer,
    serial = Promise.resolve()
  async function init() {
    root = await directory(join(home, 'JARVIS-Missions'))
    const names = (await readdir(root)).filter((n) => /^[a-f0-9]{8}\.json$/.test(n))
    for (const n of names) {
      try {
        const j = JSON.parse(await readFile(await regular(join(root, n), 32000), 'utf8'))
        if (
          j.id !== n.slice(0, 8) ||
          !idPattern.test(j.id) ||
          !Number.isFinite(j.created) ||
          typeof j.command !== 'string' ||
          missionIntent(j.command)?.op !== 'start'
        )
          continue
        if (!['done', 'failed', 'partial', 'cancelled'].includes(j.state)) {
          j.state = 'interrupted'
          j.step = 'Rerun with mission retry ' + j.id
        }
        jobs.push(j)
      } catch {
        /* preserve unreadable records without executing them */
      }
    }
    jobs.sort((a, b) => b.created - a.created)
  }
  async function persist(job) {
    const tmp = join(root, randomUUID() + '.tmp')
    await writeFile(tmp, JSON.stringify(job), { flag: 'wx', mode: 0o600 })
    await rename(tmp, join(root, job.id + '.json'))
  }
  function pump() {
    clearTimeout(timer)
    if (active) return
    const q = jobs.filter((j) => j.state === 'queued').sort((a, b) => a.due - b.due)
    const job = q[0]
    if (!job) return
    if (job.due > Date.now()) {
      timer = setTimeout(pump, job.due - Date.now())
      timer.unref()
      return
    }
    const controller = new AbortController()
    active = { job, controller }
    const { signal } = controller
    job.state = 'running'
    const step = async (text) => {
      signal.throwIfAborted()
      job.step = text
      job.log.push(text)
      await persist(job)
      signal.throwIfAborted()
    }
    void (async () => {
      try {
        await mkdir(join(root, job.id), { mode: 0o700 })
        await step('Prepare local output')
        const run = () => execute({ job, home, root: join(root, job.id), step, signal, models })
        let result
        try {
          result = await run()
        } catch (e) {
          if (
            job.kind !== 'plan' ||
            signal.aborted ||
            !String(e.message).includes('Ollama') ||
            (await readdir(join(root, job.id))).length
          )
            throw e
          await step('Retrying local planning once after model failure')
          await new Promise((resolve) => setTimeout(resolve, 1500))
          signal.throwIfAborted()
          result = await run()
        }
        await step('Verify generated files')
        const names = await readdir(join(root, job.id))
        if (!names.length) throw Error('No output generated.')
        for (const name of names.filter((n) => /\.(?:html|txt|csv|mp4|svg)$/.test(n)))
          await regular(join(root, job.id, name), 2 ** 31)
        signal.throwIfAborted()
        job.step = result.summary
        job.state = result.partial ? 'partial' : 'done'
      } catch (e) {
        controller.abort()
        job.state = job.cancel ? 'cancelled' : 'failed'
        job.step = job.cancel ? 'Stopped. Partial files may remain.' : String(e.message).slice(0, 360)
      } finally {
        job.finished = Date.now()
        try {
          await persist(job)
        } catch {
          job.step += ' · Could not save final status.'
        }
        active = null
        pump()
      }
    })()
  }
  async function handle(request) {
    if (request.op === 'flow') {
      try {
        const [steps, text] = JSON.parse(request.args)
        return { answer: JSON.stringify({ ok: true, result: runFlow(steps, text).result }) }
      } catch (e) {
        return { answer: JSON.stringify({ ok: false, message: e.message }) }
      }
    }
    await (loading ??= init())
    const { op, id } = request
    const job = jobs.find((j) => j.id === id)
    const view = (j) => ({
      id: j.id,
      kind: j.kind,
      state: j.state,
      due: j.due,
      step: j.step,
      log: j.log,
      folder: join(root, j.id),
    })
    const line = (j) => j.id + ' · ' + j.kind + ' · ' + j.state + ' · ' + j.step
    if (op === 'dashboard') return { answer: JSON.stringify(jobs.slice(0, 50).map(view)) }
    if (op === 'list') return { answer: jobs.slice(0, 10).map(line).join('\n') || help }
    if (op === 'help') return { answer: help }
    if (op !== 'start' && !job) return { answer: 'Unknown mission ID.' }
    if (op === 'result') {
      if (!['done', 'partial'].includes(job.state)) return { answer: 'Wait for a finished mission.' }
      const folder = join(root, job.id)
      await directory(folder)
      const names = await readdir(folder)
      const name = [
        'decision.txt',
        'draft.txt',
        'sales.md',
        'matches.txt',
        'health.txt',
        'director.txt',
        'research.txt',
      ].find((n) => names.includes(n))
      if (!name) return { answer: job.step + '\n' + names.join(', ') }
      const result = await readFile(await regular(join(folder, name), 2000000), 'utf8')
      return {
        answer:
          result.slice(0, 5000) +
          (result.length > 5000 ? '\nOpen the output file for the complete report.' : ''),
      }
    }
    if (op === 'preview') return preview(root, job)
    if (op === 'status') return { answer: line(job) + '\n' + join(root, job.id) }
    if (op === 'cancel') {
      if (job.state === 'queued') {
        job.state = 'cancelled'
        job.step = 'Removed from queue'
        await persist(job)
        pump()
      } else if (active?.job === job && job.state === 'running') {
        job.cancel = true
        active.controller.abort()
        return { answer: 'Stopping ' + job.id }
      }
      return { answer: line(job) }
    }
    if (op === 'retry' && ['running', 'queued'].includes(job.state)) return { answer: line(job) }
    if (jobs.filter((j) => ['queued', 'running'].includes(j.state)).length >= 12)
      return { answer: 'Queue full. Wait for a job to finish.' }
    const command = op === 'retry' ? job.command : 'mission ' + request.kind + ' ' + request.goal
    const spec = missionIntent(command)
    if (spec?.op !== 'start') return { answer: help }
    const created = Date.now(),
      due = created + (request.delay || 0) * 60000
    const next = {
      ...spec,
      id: randomUUID().slice(0, 8),
      created,
      due,
      command,
      log: [],
      state: 'queued',
      step: 'Scheduled for ' + new Date(due).toLocaleString(),
    }
    if (jobs.some((j) => j.id === next.id)) throw Error('Retry with a fresh mission ID.')
    await persist(next)
    jobs.unshift(next)
    pump()
    return {
      answer:
        'Mission ' +
        next.id +
        ' accepted. Check mission status ' +
        next.id +
        '. Output folder ' +
        join(root, next.id),
    }
  }
  return (request) => {
    const response = serial.then(() => handle(request))
    serial = response.catch(() => {})
    return response
  }
}
