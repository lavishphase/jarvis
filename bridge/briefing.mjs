import { readdir, lstat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

export async function latestExport(home = homedir()) {
  const root = join(home, 'JARVIS-Studio')
  const info = await lstat(root).catch(() => null)
  if (!info) return 'Studio · no exports yet.'
  if (!info.isDirectory() || info.isSymbolicLink()) return 'Studio · folder unavailable.'
  let latest = null
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^Export-[a-zA-Z0-9]{6}$/.test(entry.name)) continue
    const path = join(root, entry.name)
    const dir = await lstat(path).catch(() => null)
    if (!dir?.isDirectory() || dir.isSymbolicLink() || (latest && dir.mtimeMs <= latest.time)) continue
    const names = (await readdir(path, { withFileTypes: true })).filter((f) => f.isFile()).map((f) => f.name)
    const files = ['final.mp4', 'suppliers.csv', 'catalogue.html'].filter((n) => names.includes(n))
    if (files.length) latest = { time: dir.mtimeMs, text: entry.name + ' · ' + files.join(', ') }
  }
  return latest ? 'Latest Studio export · ' + latest.text : 'Studio · no exports yet.'
}

export function withBriefing(desk, status, latest = latestExport) {
  return async (command, signal) => {
    if (command.toLowerCase() !== 'today') return desk(command, signal)
    const [tasks, pc, studio] = await Promise.allSettled([desk('today', signal), status(signal), latest()])
    signal.throwIfAborted()
    return {
      answer: [
        tasks.status === 'fulfilled' ? tasks.value.answer : 'Tasks unavailable.',
        pc.status === 'fulfilled' ? pc.value.summary : 'System snapshot unavailable.',
        studio.status === 'fulfilled' ? studio.value : 'Studio unavailable.',
      ].join('\n\n'),
    }
  }
}
