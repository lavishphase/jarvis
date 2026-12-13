import { statfs } from 'node:fs/promises'
import {cpus, freemem, homedir, totalmem, uptime} from 'node:os'
import {setTimeout as sleep} from 'node:timers/promises'

const GiB = 1024 ** 3
const asGiB = bytes => (bytes / GiB).toFixed(1) + ' GiB'
const humanUptime = seconds => {
  const minutes = Math.floor(seconds / 60)
  return [Math.floor(minutes / 1440) + 'd', Math.floor(minutes / 60) % 24 + 'h', minutes % 60 + 'm'].join(' ')
}
const cpuSnapshot = () => cpus().map(({times: {user, nice, sys, irq, idle}}) =>
  ({total: user + nice + sys + irq + idle, idle}))

export function systemStatusIntent(input) {
  const text = input.trim().replace(/^(?:hey\s+)?jarvis[, :]+\s*/i, '')
  return /^(?:system status|system stats|pc status|pc ka status|cpu aur ram)(?:[.!?])?$/i.test(text)
}

export function activityPercent(before, after) {
  if (!before.length || before.length !== after.length) return null
  let total = 0
  let idle = 0
  for (const [i,current] of after.entries()) {
    const a = current.total - before[i].total
    const b = current.idle - before[i].idle
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b < 0 || b > a) return null
    total += a
    idle += b
  }
  return total > 0 ? Math.round(100 * (total - idle) / total) : null
}

export function createSystemStatus({readCpu = cpuSnapshot, readTotal = totalmem, readFree = freemem,
  readUptime = uptime, readDisk = () => statfs(homedir()), pause = sleep} = {}) {
  return async signal => {
    const before = readCpu()
    await pause(650, undefined, {signal})
    const after = readCpu()
    const utilization = activityPercent(before, after)
    const total = readTotal()
    const free = readFree()
    const up = readUptime()
    const state = [
      'CPU busy · ' + (utilization === null ? 'unavailable' : utilization + '% over ~0.65 s'),
      'Logical CPUs · ' + (after.length || 'unavailable'),
      'RAM free / total · ' + (Number.isFinite(total) && Number.isFinite(free) && total > 0 && free >= 0 && free <= total
        ? asGiB(free) + ' / ' + asGiB(total) : 'unavailable'),
      'System uptime · ' + (Number.isFinite(up) && up >= 0 ? humanUptime(up) : 'unavailable'),
    ]
    let diskLabel = 'unavailable'
    try {
      const {blocks, bavail, bsize} = await readDisk()
      const size = blocks * bsize
      const available = bavail * bsize
      if (Number.isFinite(size) && Number.isFinite(available) && size > 0 && available >= 0 && available <= size) {
        diskLabel = asGiB(available) + ' / ' + asGiB(size)
      }
    } catch { /* some host filesystems do not expose statfs */ }
    state.push('Home drive available / total · ' + diskLabel)
    signal.throwIfAborted()
    return {answer:'Local system snapshot ready.',summary:[state[0],state[2],state[4]].join('\n'),panel:{title:'SYSTEM SNAPSHOT',accent:'cyan',anim:'materialise',
      html:state.map(line => '<p class="hud-note">' + line + '</p>').join('')}}
  }
}

// Dedicated read-only telemetry socket, separate from conversation timeouts.
export function streamVitals(socket) {
  let previous = []
  let storage = null
  let tick = 0
  const sample = () => {
    if (socket.readyState !== 1 || socket.bufferedAmount > 16384) return
    if (tick++ % 30 === 0) {
      statfs(homedir()).then(({blocks,bavail,bsize}) => {
        storage = blocks > 0 ? [bavail*bsize,blocks*bsize] : null
      }).catch(() => { storage = null })
    }
    const current = cpuSnapshot()
    socket.send(JSON.stringify({
      type:'vitals', cpu:activityPercent(previous,current),
      cores:current.length, ram:[freemem(),totalmem()], storage, up:uptime()
    }))
    previous = current
  }
  const timer = setInterval(sample, 1000)
  socket.once('close', () => clearInterval(timer))
  sample()
}
