import { missionIntent } from './missions.mjs'
import { studioIntent } from './studio.mjs'
import { reportKeys, serviceIntent } from '../shared/services.mjs'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { win32 } from 'node:path'
import { parseEnv } from 'node:util'
import { desktopCommand } from './windows-desktop.mjs'
import { creatorIntent } from './creator-workflows.mjs'
import { editIntent } from './edit-queue.mjs'
import { appIntent } from './windows-apps.mjs'
import { instagramIntent } from './instagram-workflow.mjs'
import { storeIntent } from './store-audit.mjs'
import { socialSeoIntent } from './social-seo.mjs'
import { footageIntent } from './footage-tools.mjs'
import { systemStatusIntent } from './system-status.mjs'
import { localDocumentsIntent } from './local-documents.mjs'
import { learningIntent } from './learning.mjs'
import { toolCommand } from './tool-command.mjs'
import { personalDeskIntent } from './personal-desk.mjs'
import { websiteIntent } from './public-web.mjs'
import { websiteHelpNeeded } from './website-workflow.mjs'
import { workbenchIntent } from './task-workbench.mjs'

const providers = [
  { name: 'Gemini', key: 'GEMINI_API_KEY', model: 'JARVIS_GEMINI_MODEL', defaultModel: 'gemini-4-hydrogen', url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions' },
  { name: 'Groq', key: 'GROQ_API_KEY', model: 'JARVIS_GROQ_MODEL', defaultModel: 'openai/gpt-oss-20b', url: 'https://api.groq.com/openai/v1/chat/completions' },
]

export function loadCloudKeys(path = '.env.local', env = process.env) {
  let values
  try { values = parseEnv(readFileSync(path, 'utf8')) }
  catch (error) {
    if (error.code === 'ENOENT') return
    throw error
  }
  // Only provider and integration settings can be read; never listening or
  // desktop permissions. Shell environment takes precedence.
  for (const { key, model } of providers) {
    for (const name of [key, model]) {
      if (env[name] === undefined && typeof values[name] === 'string') env[name] = values[name]
    }
  }
  if (env.JARVIS_YOUTUBE_ACCESS_TOKEN === undefined && typeof values.JARVIS_YOUTUBE_ACCESS_TOKEN === 'string') {
    env.JARVIS_YOUTUBE_ACCESS_TOKEN = values.JARVIS_YOUTUBE_ACCESS_TOKEN
  }
  for (const key of [...reportKeys,'JARVIS_INSTAGRAM_PAGE_TOKEN','JARVIS_INSTAGRAM_API_VERSION','JARVIS_INSTAGRAM_TIMEZONE','VIDIQ_API_KEY','JARVIS_OLLAMA_MODEL','JARVIS_REVIEW_MODEL','JARVIS_VISION_MODEL']) {
    if (env[key] === undefined && typeof values[key] === 'string') env[key] = values[key]
  }
}

export function cloudMode(env = process.env) {
  return env.JARVIS_BACKEND === 'cloud' ||
    (env.JARVIS_BACKEND !== 'claude' && providers.some(({ key }) => env[key]?.trim()))
}

const instructions = "You are JARVIS, a concise voice assistant. Match the user's language, including Hinglish. Answer in plain speech. You have no model-controlled tools and cannot see, open, or change files, apps, or websites. Do not claim to perform those actions."

class ProviderFailure extends Error {
  constructor(label, retry) {
    super(label)
    this.retry = retry
  }
}

export function makeCloudReply({ env = process.env, request = fetch, timeoutMs = 25_000 } = {}) {
  return async (history, signal, onDelta = () => {}) => {
    const active = providers.filter(({ key }) => env[key]?.trim())
    if (!active.length) {
      throw new Error('No AI key configured. Add GEMINI_API_KEY or GROQ_API_KEY to .env.local and restart JARVIS.')
    }
    let last
    for (const { name, url, key, model, defaultModel } of active) {
      signal.throwIfAborted()
      const deadline = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
      let answer = ''
      try {
        const response = await request(url, {
          method: 'POST',
          redirect: 'error',
          headers: { Authorization: 'Bearer ' + env[key].trim(), 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: env[model]?.trim() || defaultModel,
            messages: [{ role: 'system', content: instructions }, ...history],
            stream: true,
          }),
          signal: deadline,
        })
        if (!response.ok) {
          const code = response.status
          try { await response.body?.cancel() } catch { /* irrelevant error body */ }
          throw new ProviderFailure(name + ' request failed (HTTP ' + code + ').', [401, 402, 403, 404, 408, 429].includes(code) || code >= 500)
        }
        if (!response.body) throw new ProviderFailure(name + ' returned no response body.', true)
        let pending = ''
        let finished = false
        let ended = false
        const stream = response.body.pipeThrough(new TextDecoderStream())
        for await (const chunk of stream) {
          pending += chunk
          if (pending.length > 262144) throw new ProviderFailure(name + ' returned an oversized event.', true)
          let newline
          while ((newline = pending.indexOf('\n')) >= 0) {
            const line = pending.slice(0, newline).trim()
            pending = pending.slice(newline + 1)
            if (!line.startsWith('data:')) continue
            const data = line.slice(5).trim()
            if (data === '[DONE]') { finished = true; ended = true; break }
            if (!data) continue
            const event = JSON.parse(data)
            if (event.error) throw new ProviderFailure(name + ' returned a stream error.', false)
            const choice = event.choices?.[0]
            if (choice?.finish_reason === 'content_filter' || choice?.finish_reason === 'safety') {
              throw new ProviderFailure(name + ' declined to answer this request.', false)
            }
            if (choice?.finish_reason) finished = true
            const delta = choice?.delta?.content
            if (typeof delta === 'string' && delta) {
              answer += delta
              onDelta(delta)
            }
          }
          if (ended) break
          if (answer.length >= 16_000) break
        }
        signal.throwIfAborted()
        if (!answer.trim()) throw new ProviderFailure(name + ' did not return a visible answer.', false)
        if (!finished && answer.length < 16_000) throw new ProviderFailure(name + ' stopped before completing its answer.', false)
        return { provider: name, answer }
      } catch (error) {
        signal.throwIfAborted()
        last = error instanceof ProviderFailure ? error : new ProviderFailure(
          deadline.aborted ? name + ' timed out.' : name + ' connection interrupted.', true,
        )
        // Never send the same question to a second provider after visibly starting
        // an answer, or to get around a provider's refusal.
        if (answer || !last.retry) throw last
      }
    }
    throw last
  }
}

const names = new Map([
  ['calculator', 'calculator'], ['calc', 'calculator'],
  ['notepad', 'text editor'], ['text editor', 'text editor'],
  ['file explorer', 'file explorer'], ['explorer', 'file explorer'],
])

export function localApp(text) {
  return names.get(text.trim().toLowerCase().match(/^open (calculator|calc|notepad|text editor|file explorer|explorer)[.!]?$/)?.[1])
}

export function launchLocalApp(app, { platform = process.platform, env = process.env, start = spawn } = {}) {
  const commands = platform === 'win32'
    ? { calculator: 'calc.exe', 'text editor': 'notepad.exe', 'file explorer': 'explorer.exe' }
    : platform === 'linux'
      ? { calculator: 'gnome-calculator', 'text editor': 'gedit', 'file explorer': 'nautilus' }
      : {}
  if (!Object.hasOwn(commands, app)) return Promise.reject(new Error('App unavailable.'))
  // Windows programs use an absolute system path, always with no shell and
  // no arguments from user text or model output.
  const exe = platform === 'win32' ? win32.join(env.SystemRoot || 'C:\\Windows', ...(app === 'file explorer' ? [] : ['System32']), commands[app]) : commands[app]
  // In particular, don't hand model credentials to desktop apps.
  const desktopEnv = Object.fromEntries(Object.entries(env).filter(([key]) =>
    /^(path|pathext|systemroot|windir|userprofile|appdata|localappdata|programdata|temp|tmp|home|user|display|wayland_display|xdg_runtime_dir|dbus_session_bus_address|lang|lc_.+)$/i.test(key)))
  return new Promise((resolve, reject) => {
    const child = start(exe, [], { shell: false, detached: true, stdio: 'ignore', env: desktopEnv })
    child.once('error', reject)
    child.once('spawn', () => { child.unref(); resolve() })
  })
}

export function attachCloudChat(socket, { reply, missions, studio, services, servicesOnly=false, learning, allowApps = false, launch = launchLocalApp, desktop, workflows, editor, windowsApps, instagram, storeAudit, socialSeo, website, taskWorkbench, personalDesk, footageTools, localDocuments, systemStatus } = {}) {
  const history = []
  let active
  const send = (message) => {
    if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message))
  }
  const stop = () => { active?.abort(); active = undefined }
  socket.on('close', stop)
  socket.on('message', async (raw) => {
    let msg
    try { msg = JSON.parse(raw.toString()) } catch { return }
    if (msg?.type === 'interrupt') { stop(); return }
    if (servicesOnly && msg?.type !== 'service') return
    if ((msg?.type !== 'ask' && msg?.type !== 'lesson' && msg?.type !== 'service') || typeof msg.text !== 'string' || !msg.text.trim()) return
    stop()
    const turn = new AbortController()
    active = turn
    const ask = typeof msg.id === 'string' ? msg.id : null
    const emit = (value) => { if (active === turn && !turn.signal.aborted) send({ ...value, ask }) }
    const mission = msg.type === 'lesson' ? null : missionIntent(msg.text)
    if (mission) {
      try {
        const result = missions ? await missions(mission) : {answer:'Open Apps, Desktop or Offline mode for Mission Control.'}
        emit({type:'text',delta:result.answer})
        emit({type:'done',text:result.answer,costUsd:null})
      } catch { emit({type:'error',message:'Mission unavailable. Check the local output directory.'}) }
      finally { if(active===turn)active=undefined }
      return
    }
    const action = msg.type === 'lesson' ? null : studioIntent(msg.text)
    if (action) {
      const pulse = setInterval(() => emit({type:'studio-progress'}), 15000)
      try {
        const {answer} = studio ? await studio(action, turn.signal)
          : {answer:'Open Start-JARVIS-Apps.cmd or the Desktop launcher to use Studio.'}
        emit({type:'text',delta:answer})
        emit({type:'done',text:answer,costUsd:null})
      } catch (err) {
        const message = err.code ? 'Check Studio file access and free disk space.' : err.message
        emit({type:'error',message:'Studio: '+message})
      } finally {
        clearInterval(pulse)
        if(active===turn)active=undefined
      }
      return
    }
    const service = msg.type === 'lesson' ? null : serviceIntent(msg.text)
    if (service || msg.type === 'service') {
      try {
        const result = service && services && msg.text.length <= 280
          ? await services(service,turn.signal)
          : { answer: 'Use APPS in Desktop mode with a listed service name.' }
        if(result.panel)emit({type:'panel',panel:result.panel})
        emit({type:'text',delta:result.answer})
        emit({type:'done',text:result.answer,costUsd:null})
      } catch {
        emit({type:'error',message:'Service request unavailable.'})
      } finally { if(active===turn)active=undefined }
      return
    }
    if (learning || learningIntent(msg.text) || msg.type === "lesson") {
      try {
        const result = learning ? await learning(msg.text,turn.signal)
          : {answer:'Open Start-JARVIS-Desktop.cmd or Start-JARVIS-Offline.cmd to teach personal skills.'}
        if (turn.signal.aborted || active !== turn) return
        if (!result && msg.type === 'lesson') {
          emit({type:'done',text:'Use a learning command. Try skills help.',costUsd:null})
          active = undefined
          return
        }
        if (result) {
          if (result.panel) emit({type:'panel',panel:result.panel})
          emit({type:'text',delta:result.answer})
          emit({type:'done',text:result.answer,costUsd:null})
          active = undefined
          return
        }
      } catch {
        emit({type:'error',message:'Learning unavailable. No model fallback was used.'})
        if (active === turn) active = undefined
        return
      }
    }
    const toolResult = toolCommand(msg.text)
    if (toolResult !== null) {
      emit({ type: "text", delta: toolResult })
      emit({ type: "done", text: toolResult, costUsd: null })
      if (active === turn) active = null
      return
    }
    const question = msg.text.trim().slice(0, 8000)
    const task = workbenchIntent(question)
    const site = websiteIntent(question) ?? (!task && websiteHelpNeeded(question) ? {op:'help'} : null)
    const seo = socialSeoIntent(question)
    const ig = instagramIntent(question)
    const store = storeIntent(question)
    const edit = editIntent(question)
    const workflow = creatorIntent(question)
    const local = desktopCommand(question)
    const app = localApp(question)
    const installed = app ? null : appIntent(question)
    try {
      if (task?.routine) {
        const {answer,panel} = msg.text.trim().length > 1800
          ? {answer:'Shorten this routine to 1800 characters.'}
          : taskWorkbench
            ? await taskWorkbench(task,turn.signal)
            : {answer:'Open Start-JARVIS-Desktop.cmd or Start-JARVIS-Offline.cmd to use routines.'}
        if(panel)emit({type:'panel',panel})
        emit({type:'text',delta:answer})
        emit({type:'done',text:answer,costUsd:null})
        return
      }
      if (systemStatusIntent(question)) {
        const {answer,panel} = systemStatus ? await systemStatus(turn.signal)
          : {answer:'Open Start-JARVIS-Desktop.cmd or Start-JARVIS-Offline.cmd to view local system status.'}
        if (panel) emit({type:'panel',panel})
        emit({type:'text',delta:answer})
        emit({type:'done',text:answer,costUsd:null})
        return
      }
      const doc = localDocumentsIntent(question)
      if (doc) {
        const { answer, panel } = localDocuments
          ? await localDocuments(doc, turn.signal)
          : { answer: 'Open Start-JARVIS-Desktop.cmd or Start-JARVIS-Offline.cmd to use local documents.' }
        if (panel) emit({ type:'panel',panel })
        emit({ type:'text',delta:answer })
        emit({ type:'done',text:answer,costUsd:null })
        return
      }
      const footage = footageIntent(question)
      if (footage) {
        const { answer } = footageTools
          ? await footageTools(footage, turn.signal)
          : { answer: 'Open Start-JARVIS-Desktop.cmd or Start-JARVIS-Offline.cmd to edit footage.' }
        emit({ type:'text',delta:answer })
        emit({ type:'done',text:answer,costUsd:null })
        return
      }
      const desk = personalDeskIntent(question)
      if (desk !== null) {
        const { answer } = personalDesk
          ? await personalDesk(desk, turn.signal)
          : { answer: 'Open Start-JARVIS-Desktop.cmd or Start-JARVIS-Offline.cmd to use your local desk.' }
        emit({ type:'text',delta:answer })
        emit({ type:'done',text:answer,costUsd:null })
        return
      }
      if (seo || ig || store) {
        const handler = seo ? socialSeo : (ig ? instagram : storeAudit)
        const { answer, panel } = handler
          ? await handler(seo ?? ig ?? store, turn.signal)
          : { answer: 'Open Start-JARVIS-Desktop.cmd to use this local workflow.' }
        if (panel) emit({ type:'panel',panel })
        emit({ type:'text',delta:answer })
        emit({ type:'done',text:answer,costUsd:null })
        return
      }
      if (edit) {
        const { answer, panel } = editor
          ? editor.handle(edit)
          : { answer: 'Open Start-JARVIS-Desktop.cmd to edit videos locally.' }
        if (panel) emit({ type: 'panel', panel })
        emit({ type: 'text', delta: answer })
        emit({ type: 'done', text: answer, costUsd: null })
        return
      }
      if (workflow) {
        const { answer, panel } = workflows
          ? await workflows(workflow, turn.signal)
          : { answer: 'Open Start-JARVIS-Desktop.cmd to run creator workflows locally.' }
        if (panel) emit({ type: 'panel', panel })
        emit({ type: 'text', delta: answer })
        emit({ type: 'done', text: answer, costUsd: null })
        return
      }
      if (local) {
        const { answer, panel } = desktop
          ? await desktop(local, turn.signal)
          : { answer: 'Desktop control is off. Open Start-JARVIS-Desktop.cmd to enable it.' }
        if (panel) emit({ type: 'panel', panel })
        emit({ type: 'text', delta: answer })
        emit({ type: 'done', text: answer, costUsd: null })
        return
      }
      if (site || (task && (!installed || /\b(and|aur|then|phir|fir)\b/i.test(task.goal??'')) && !app)) {
        const handler=site ? website : taskWorkbench
        const {answer,panel}=handler
          ? await handler(site??task,turn.signal)
          : {answer:'Open Start-JARVIS-Desktop.cmd to use this local workflow.'}
        if(panel)emit({type:'panel',panel})
        emit({type:'text',delta:answer})
        emit({type:'done',text:answer,costUsd:null})
        return
      }
      if (app) {
        let answer = 'App launch is off. Restart JARVIS with --local-apps to enable it.'
        if (allowApps) {
          try { await launch(app); answer = 'Opened ' + app + '.' }
          catch { answer = 'I could not open ' + app + ' on this computer.' }
        }
        emit({ type: 'text', delta: answer })
        emit({ type: 'done', text: answer, costUsd: null })
        return
      }
      if (installed) {
        const { answer, panel } = windowsApps
          ? await windowsApps(installed, turn.signal)
          : { answer: 'Open Start-JARVIS-Desktop.cmd to use installed-app commands.' }
        if (panel) emit({ type:'panel',panel })
        emit({ type:'text',delta:answer })
        emit({ type:'done',text:answer,costUsd:null })
        return
      }
      const user = { role: 'user', content: question }
      const { answer } = await reply([...history, user], turn.signal, (delta) => emit({ type: 'text', delta }))
      if (active !== turn || turn.signal.aborted) return
      history.push(user, { role: 'assistant', content: answer })
      if (history.length > 16) history.splice(0, 2)
      emit({ type: 'done', text: answer, costUsd: null })
    } catch (error) {
      emit({ type: 'error', message: error.message })
    } finally {
      if (active === turn) active = undefined
    }
  })
}
