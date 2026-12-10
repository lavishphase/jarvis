import { spawn } from 'node:child_process'
import { timingSafeEqual } from 'node:crypto'
import { win32 } from 'node:path'
import { fileURLToPath } from 'node:url'
import { trimVideo, videoCommand } from './local-video.mjs'

const helper = fileURLToPath(new URL('./windows-desktop.ps1', import.meta.url))
const keys = new Map(Object.entries({
  tab: [9], enter: [13], escape: [27], backspace: [8], space: [32],
  left: [37], up: [38], right: [39], down: [40], home: [36], end: [35],
  pageup: [33], pagedown: [34],
  'ctrl+a': [17, 65], 'ctrl+c': [17, 67], 'ctrl+v': [17, 86],
  'ctrl+f': [17, 70], 'ctrl+s': [17, 83], 'ctrl+z': [17, 90], 'ctrl+l': [17, 76],
  'ctrl+t': [17, 84], 'ctrl+w': [17, 87], 'ctrl+tab': [17, 9],
  'ctrl+shift+tab': [17, 16, 9], 'shift+tab': [16, 9],
}))

export function desktopAuthorized({ protocol, token, origin, loopback }) {
  if (!loopback || !/^http:\/\/(localhost|127\.0\.0\.1):5173$/.test(origin ?? '') ||
      !/^[a-f0-9]{48}$/.test(token ?? '') || !/^jarvis-desktop\.[a-f0-9]{48}$/.test(protocol ?? '')) return false
  return timingSafeEqual(Buffer.from(protocol.slice(15)), Buffer.from(token))
}

export function desktopCommand(input) {
  // Invalid desktop commands are still handled locally; their text may contain
  // information the user never intended to send to a model.
  const m = /^desktop(?:\s+([\s\S]+)|[.!?])?$/i.exec(input.trim())
  if (!m) return null
  const command = m[1]?.trim() ?? ''
  const normalized = command.toLowerCase().replace(/[.!?]$/, '')
  if (['help', 'windows', 'screenshot', 'release', 'focus'].includes(normalized)) return { op: normalized }
  const select = /^select\s+([1-9]\d?)$/i.exec(normalized)
  if (select) return { op: 'select', index: Number(select[1]) - 1 }
  const press = /^press\s+(.+)$/i.exec(normalized)
  if (press && keys.has(press[1])) return { op: 'press', keys: keys.get(press[1]) }
  const move = /^(move|click|right click|double click)\s+(\d{1,5})\s+(\d{1,5})$/i.exec(normalized)
  if (move) return { op: 'mouse', action: move[1].replaceAll(' ', '-'), x: Number(move[2]), y: Number(move[3]) }
  const edit = videoCommand(command)
  if (edit) return edit
  const type = /^type\s+([^\x00-\x1f\x7f]{1,1000})$/i.exec(command)
  if (type) return { op: 'type', text: type[1] }
  const scroll = /^scroll\s+(up|down)(?:\s+([1-5]))?$/i.exec(normalized)
  if (scroll) return { op: 'scroll', amount: (scroll[1] === 'up' ? 1 : -1) * Number(scroll[2] || 3) }
  return { op: 'help' }
}

export function runWindowsDesktop(command, signal, start = spawn) {
  signal.throwIfAborted()
  const root = process.env.SystemRoot || 'C:\\Windows'
  const exe = win32.join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
    /^(path|pathext|systemroot|windir|userprofile|appdata|localappdata|programdata|temp|tmp|home|systemdrive|username|userdomain)$/i.test(name)))
  const request = JSON.stringify(command)
  if (!request || request.length > 16000) return Promise.reject(new Error('Desktop request is too large.'))
  // A process-scoped value avoids blocking on Windows stdin and keeps the
  // request off the command line. The helper erases it before compiling.
  env.JARVIS_DESKTOP_REQUEST = request
  return new Promise((resolve, reject) => {
    const deadline = AbortSignal.timeout(75_000)
    const controller = AbortSignal.any([signal, deadline])
    const job = start(exe, ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned', '-File', helper], {
      shell: false, windowsHide: true, env, signal: controller,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const chunks = []
    let bytes = 0
    let stage = 'starting PowerShell'
    let markers = ''
    job.stdout.on('data', (chunk) => {
      bytes += chunk.length
      if (bytes <= 32768) chunks.push(chunk)
      else job.kill()
    })
    job.stderr.on('data', (chunk) => {
      markers = (markers + chunk.toString('utf8')).slice(-1024)
      if (markers.includes('JARVIS_HELPER:ready')) stage = 'running the desktop command'
      else if (markers.includes('JARVIS_HELPER:compiling')) stage = 'compiling the Windows helper'
    })
    job.on('error', (error) => reject(deadline.aborted && !signal.aborted
      ? new Error('Desktop helper timed out while ' + stage + '.')
      : error))
    job.on('close', (code) => {
      if (code || bytes > 32768) { reject(new Error('Desktop helper stopped while ' + stage + '.')); return }
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/, ''))) }
      catch { reject(new Error('Desktop helper returned no result while ' + stage + '.')) }
    })
  })
}

const help = 'Desktop commands: windows, select 1, type followed by text, press tab, click 120 80, scroll down, screenshot, or release. Start each command with desktop.'
const escape = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const panel = (title, html) => ({ title, html, anim: 'materialise', accent: 'cyan' })

export function createDesktopControl({ enabled = false, platform = process.platform, run = runWindowsDesktop, trim = trimVideo } = {}) {
  let windows = []
  let target
  let listedAt = 0
  let running = false
  return async (command, signal) => {
    if (command.op === 'help') return { answer: help }
    if (platform !== 'win32') return { answer: 'Desktop control is available on native Windows only.' }
    if (!enabled) return { answer: 'Desktop control is off. Open Start-JARVIS-Desktop.cmd to enable it.' }
    if (command.op === 'release') {
      target = undefined
      windows = []
      listedAt = 0
      return { answer: 'Desktop window released.' }
    }
    if (running) return { answer: 'One desktop command is still running. Try again in a moment.' }
    if (command.op === 'select') {
      if (Date.now() - listedAt > 120_000 || !windows[command.index]) return { answer: 'Say desktop windows first and pick a number from the list.' }
      target = windows[command.index]
      return { answer: 'Window selected. Input will only go to that window.' }
    }
    const standalone = ['windows', 'screenshot', 'trim'].includes(command.op)
    if (!standalone && !target) return { answer: 'Select a window first. Say desktop windows, then desktop select and its number.' }
    running = true
    try {
      const result = command.op === 'trim' ? await trim(command, signal) : await run(standalone ? command : { ...command, target }, signal)
      signal.throwIfAborted()
      if (!result?.ok) {
        if (result?.code === 'ffmpeg') return { answer: 'Video editing requires FFmpeg installed on this PC.' }
        if (result?.code === 'video-file') return { answer: 'Put the video directly in your Windows Videos folder and check its file name.' }
        if (result?.code === 'video-error') return { answer: 'The video could not be trimmed. Check the time range and try a shorter clip.' }
        if (result?.code === 'stale') {
          target = undefined
          return { answer: 'The selected window closed or changed. List windows and select it again.' }
        }
        if (result?.code === 'focus') return { answer: 'Windows did not focus the selected window. Switch to it and try again.' }
        if (result?.code === 'point') return { answer: 'Those coordinates are outside the selected window or covered by another window.' }
        return { answer: 'Windows could not complete that desktop action.' }
      }
      if (command.op === 'windows') {
        windows = Array.isArray(result.windows) ? result.windows.filter((w) =>
          /^\d+$/.test(w?.handle) && Number.isInteger(w.pid) && typeof w.title === 'string').slice(0, 30) : []
        listedAt = Date.now()
        const rows = windows.map((w, i) =>
          '<div class="hud-row"><span class="hud-idx">' + (i + 1) + '</span><span class="hud-label">' + escape(w.title.slice(0, 160)) + '</span></div>').join('')
        return {
          answer: windows.length ? 'Windows are listed on the HUD. Say desktop select and the window number.' : 'No suitable windows are open.',
          panel: panel('OPEN WINDOWS', '<div class="hud-rows">' + (rows || '<p>No suitable windows.</p>') + '</div>'),
        }
      }
      if (command.op === 'trim') return {
        answer: 'Trimmed video saved locally. The original is unchanged. See the HUD for the output path.',
        panel: panel('TRIMMED VIDEO', '<p class="hud-note">' + escape(result.path ?? '') + '</p>'),
      }
      if (command.op === 'screenshot') return {
        answer: 'Screenshot saved locally. See the HUD for the path.',
        panel: panel('SCREENSHOT SAVED', '<p class="hud-note">' + escape(result.path ?? '') + '</p>'),
      }
      return { answer: { focus: 'Window focused.', press: 'Key sent.', type: 'Text entered.', mouse: 'Mouse action completed.', scroll: 'Scrolled.' }[command.op] }
    } catch (error) {
      if (signal.aborted) throw error
      return { answer: 'Windows desktop helper is blocked or unavailable. No success was confirmed.' }
    } finally {
      running = false
    }
  }
}
