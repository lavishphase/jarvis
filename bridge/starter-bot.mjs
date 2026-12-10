import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// This template is trusted code from the JARVIS repository, not model output.
const source = `import { pathToFileURL } from 'node:url'

export function answer(message) {
  if (message?.chat?.type !== 'private' || typeof message.text !== 'string') return null
  switch (message.text.trim().split(/\\s+/, 1)[0].toLowerCase()) {
    case '/start': return 'Welcome! Send /help to see my commands.'
    case '/help': return '/start - welcome\\n/help - commands\\n/ping - health check'
    case '/ping': return 'Pong!'
    default: return null
  }
}

async function serve() {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim()
  if (!/^\\d{5,}:[-\\w]{20,}$/.test(token ?? '')) throw new Error('Set TELEGRAM_BOT_TOKEN locally before running.')
  const url = 'https://api.telegram.org/bot' + token + '/'
  const call = async (method, body) => {
    const r = await fetch(url + method, {
      method: 'POST', redirect:'error', headers: { 'Content-Type':'application/json' },
      body:JSON.stringify(body), signal:AbortSignal.timeout(30_000),
    })
    if (!r.ok) throw new Error('Telegram returned HTTP ' + r.status)
    const data = await r.json()
    if (!data.ok) throw new Error('Telegram rejected ' + method)
    return data.result
  }
  let offset = 0
  let stopping = false
  process.on('SIGINT', () => { stopping = true })
  console.log('Telegram bot polling private chats.')
  while (!stopping) {
    try {
      const updates = await call('getUpdates', { offset, timeout: 20, allowed_updates:['message'] })
      for (const {update_id, message} of updates) {
        offset = update_id + 1
        const text = answer(message)
        if (text) await call('sendMessage', { chat_id:message.chat.id, text })
      }
    } catch {
      console.error('Telegram request failed; check token and connection.')
      await new Promise((resolve) => setTimeout(resolve, 2500))
    }
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  serve().catch((error) => { console.error(error.message); process.exitCode = 1 })
}
`
const tests = `import assert from 'node:assert/strict'
import test from 'node:test'
import { answer } from './bot.mjs'

test('private commands work without connecting to Telegram', () => {
  const direct = (text) => answer({ text, chat: { type:'private' } })
  assert.match(direct('/start'), /Welcome/)
  assert.match(direct('/help'), /ping/)
  assert.equal(direct('/ping'), 'Pong!')
  assert.equal(direct('hello'), null)
  assert.equal(answer({ text:'/ping', chat:{ type:'group' } }), null)
})
`

export async function buildStarterBot(name, signal, { root } = {}) {
  if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9_-]{1,39}$/i.test(name) || !root) throw new Error('Choose a project name using letters, digits or dashes.')
  signal.throwIfAborted()
  await mkdir(root, { recursive:true })
  const directory = await mkdtemp(join(root, 'telegram-' + name + '-'))
  await Promise.all([
    writeFile(join(directory, 'bot.mjs'), source, {flag:'wx'}),
    writeFile(join(directory, 'bot.test.mjs'), tests, {flag:'wx'}),
    writeFile(join(directory, '.gitignore'), '.env\n.env.*\nnode_modules/\n', {flag:'wx'}),
    writeFile(join(directory, 'README.md'), '# ' + name + '\n\nOffline tests: `node --test`. Set TELEGRAM_BOT_TOKEN privately in your shell, then run `node bot.mjs` to connect the bot. Do not commit the token. This starter handles /start, /help and /ping in private chats. Nothing has been deployed.\n', {flag:'wx'}),
  ])
  signal.throwIfAborted()
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
    /^(path|pathext|systemroot|windir|home|temp|tmp|localappdata)$/i.test(name)))
  await new Promise((resolve, reject) => {
    const job = spawn(process.execPath, ['--test', join(directory, 'bot.test.mjs')], {
      cwd:directory, env, shell:false, windowsHide:true, stdio:'ignore',
      signal:AbortSignal.any([signal, AbortSignal.timeout(25_000)]),
    })
    job.once('error', reject)
    job.once('close', (code) => code === 0 ? resolve() : reject(new Error('The starter files were created, but offline tests did not pass.')))
  })
  return { directory }
}
