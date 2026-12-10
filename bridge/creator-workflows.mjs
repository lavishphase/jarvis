import { randomInt } from 'node:crypto'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { inspectUploadFile } from './youtube-private.mjs'
import { trimVideo } from './local-video.mjs'
import { buildStarterBot } from './starter-bot.mjs'

const cleanTitle = (s) => s.length > 0 && s.length <= 100 && !/[<>\p{Cc}]/u.test(s)
const fileName = (s) => /^[-\w][^\\/:*?"<>|\p{Cc}]{0,174}\.mp4$/iu.test(s)
const html = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const panel = (title, lines) => ({
  title, html: lines.map((line) => '<p class="hud-note">' + html(line) + '</p>').join(''), accent: 'cyan', anim: 'materialise',
})

export function creatorIntent(text) {
  text = text.trim().replace(/^(?:hey\s+)?jarvis[, ]+/i, '')
  if (/^cancel upload[.!]?$/i.test(text)) return { op: 'cancel' }
  const confirm = /^confirm upload (\d{6})[.!]?$/i.exec(text)
  if (confirm) return { op: 'confirm', code: confirm[1] }
  if (/^confirm upload\b/i.test(text)) return { op: 'upload-help' }
  const edit = /^trim "([^"]+)" from (\d+(?:\.\d+)?) to (\d+(?:\.\d+)?) and upload (?:it )?to youtube as "([^"]+)"[.!]?$/i.exec(text) ??
    /^"([^"]+)" ko (\d+(?:\.\d+)?) se (\d+(?:\.\d+)?)(?: seconds?)? tak (?:trim|cut) (?:karke|kar ke) youtube (?:pe|par) "([^"]+)" naam se upload (?:kar do|kr de)[.!]?$/i.exec(text)
  if (edit) {
    const [, name, from, to, title] = edit
    const start = Number(from)
    const duration = Number(to) - start
    if (fileName(name) && cleanTitle(title) && Number.isFinite(start) && start < 100000 && duration > 0 && duration <= 120) {
      return { op: 'prepare', name, title, trim: { op: 'trim', name, start, duration } }
    }
    return { op: 'upload-help' }
  }
  const exported = /^upload edit ([a-f0-9]{8}) to youtube as "([^"]+)"[.!]?$/i.exec(text)
  if (exported) return cleanTitle(exported[2])
    ? { op:'prepare', editId:exported[1].toLowerCase(), title:exported[2] } : { op:'upload-help' }
  const upload = /^upload "([^"]+)" to youtube as "([^"]+)"[.!]?$/i.exec(text) ??
    /^"([^"]+)" youtube (?:pe|par) "([^"]+)" naam se upload (?:kar do|kr de)[.!]?$/i.exec(text)
  if (upload) return fileName(upload[1]) && cleanTitle(upload[2])
    ? { op: 'prepare', name: upload[1], title: upload[2] } : { op: 'upload-help' }
  if (/^(?:trim |edit |upload ).*\byoutube\b/i.test(text)) return { op: 'upload-help' }
  const pack = /^(?:creator pack(?: for|:)?|(?:make|create|draft) (?:me )?(?:a )?(?:marketing plan|youtube launch plan) for)\s+([\s\S]{8,2000})$/i.exec(text) ??
    /^([\s\S]{3,2000}) ke liye marketing plan (?:bana do|bna de)[.!]?$/i.exec(text)
  if (pack) return { op: 'pack', brief: pack[1].trim() }
  const bot = /^(?:build|create|make) (?:me )?(?:a )?telegram (?:starter )?bot (?:named|called) ([a-z0-9][a-z0-9_-]{1,39})[.!]?$/i.exec(text) ??
    /^([a-z0-9][a-z0-9_-]{1,39}) naam ka telegram (?:starter )?bot (?:bana do|bna de)[.!]?$/i.exec(text)
  if (bot) return { op: 'bot', name: bot[1] }
  return null
}

export function createCreatorWorkflows({ enabled = false, youtube, reply, videoRoot = join(homedir(), 'Videos'),
  draftRoot = join(homedir(), 'JARVIS'), trim = trimVideo, inspect = inspectUploadFile, buildBot = buildStarterBot, editOutput,
  now = Date.now, makeCode = () => String(randomInt(100000, 1000000)) } = {}) {
  let pending
  let sequence = 0
  let uploading = false
  return async (intent, signal) => {
    if (!enabled) return { answer: 'Open Start-JARVIS-Desktop.cmd to run creator workflows locally.' }
    if (intent.op === 'upload-help') return { answer: 'Try: upload "clip.mp4" to YouTube as "My title". I will show the exact file and channel before any private upload.' }
    if (intent.op === 'cancel') {
      sequence++
      pending = undefined
      return { answer: uploading ? 'The upload was interrupted. Check YouTube Studio before retrying.' : 'Pending upload cancelled.' }
    }
    if (intent.op === 'confirm') {
      if (uploading) return { answer: 'An upload is already running. Check YouTube Studio before starting another.' }
      if (!pending || now() > pending.expires || intent.code !== pending.code) return { answer: 'There is no matching upload approval. Prepare the upload again and use the code shown on the HUD.' }
      const approved = pending
      pending = undefined
      uploading = true
      try {
        const result = await youtube.upload({ clip: approved.clip, title: approved.title, channelId: approved.channel.id, root: videoRoot }, signal)
        return { answer: 'Private upload confirmed. Review it in YouTube Studio.',
          panel: panel('YOUTUBE UPLOAD', [approved.title, 'Private · ' + approved.channel.name, result.url]) }
      } finally { uploading = false }
    }
    if (intent.op === 'prepare') {
      if (uploading) return { answer: 'Wait for the current upload to finish first.' }
      const generation = ++sequence
      pending = undefined
      const channel = await youtube.channel(signal)
      let input = intent.editId ? editOutput?.(intent.editId) : join(videoRoot, intent.name)
      if (!input) throw new Error('Export the finished edit first, then use its edit ID.')
      if (intent.trim) {
        const edited = await trim(intent.trim, signal, { root: videoRoot })
        if (!edited.ok) throw new Error('The edit did not finish. Check the video filename, trim range and FFmpeg installation.')
        input = edited.path
      }
      const clip = await inspect(input, videoRoot)
      signal.throwIfAborted()
      if (generation !== sequence) return { answer: 'That upload preview was replaced.' }
      const code = makeCode()
      pending = { clip, title: intent.title, channel, code, expires: now() + 5 * 60_000 }
      return { answer: 'Preview ready. Nothing has been uploaded. Check the file and channel on the HUD.',
        panel: panel('REVIEW PRIVATE UPLOAD', [clip.rel, channel.name + ' · ' + channel.id, intent.title, 'Visibility: Private', 'Confirm upload ' + code + ' · expires in 5 minutes']) }
    }
    if (intent.op === 'pack') {
      const task = 'Write a Markdown YouTube creator pack based only on this brief. Include five title options, one description, a thumbnail brief, a short hook, a seven-day promotion plan, and one measurable growth experiment. Do not invent performance data or claim anything is posted. Match the language of the brief.\n\nBrief:\n' + intent.brief
      const { answer } = await reply([{ role: 'user', content: task }], signal)
      signal.throwIfAborted()
      await mkdir(draftRoot, { recursive: true })
      const dir = await mkdtemp(join(draftRoot, 'creator-pack-'))
      const output = join(dir, 'creator-pack.md')
      await writeFile(output, answer.trim() + '\n', { flag: 'wx' })
      return { answer: 'Creator pack saved. It is a draft; nothing was posted.',
        panel: panel('CREATOR PACK', [output, 'Titles · description · thumbnail · seven-day plan · growth experiment']) }
    }
    if (intent.op === 'bot') {
      const result = await buildBot(intent.name, signal, { root: draftRoot })
      return { answer: 'Telegram starter bot created and its offline tests passed. It has not been connected or deployed.',
        panel: panel('TELEGRAM STARTER', [result.directory, 'Commands: /start, /help, /ping', 'API token and additional features are not configured.']) }
    }
    return { answer: 'No workflow matched.' }
  }
}
