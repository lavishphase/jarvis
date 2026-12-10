import { open, realpath } from 'node:fs/promises'
import { isAbsolute, relative, sep } from 'node:path'

const api = 'https://www.googleapis.com'
const limit = 32 * 1024 * 1024
const permittedHosts = new Set(['www.googleapis.com', 'youtube.googleapis.com'])

export async function inspectUploadFile(path, root) {
  const base = await realpath(root)
  const file = await realpath(path)
  const rel = relative(base, file)
  if (!rel || isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep) ||
      !/\.mp4$/i.test(rel)) throw new Error('Place an MP4 in the local Videos folder first.')
  const handle = await open(file, 'r')
  try {
    const stats = await handle.stat()
    if (!stats.isFile() || stats.size < 1 || stats.size > limit) throw new Error('Choose a nonempty MP4 up to 32 MiB.')
    return { file, rel, size: stats.size, mtime: stats.mtimeMs, inode: stats.ino, dev: stats.dev }
  } finally { await handle.close() }
}

function allowedUploadURL(header) {
  try {
    const url = new URL(header)
    return url.protocol === 'https:' && permittedHosts.has(url.hostname) &&
      !url.port && !url.username && !url.password && !url.hash &&
      url.pathname === '/upload/youtube/v3/videos' && Boolean(url.searchParams.get('upload_id'))
      ? url : null
  } catch { return null }
}

export function createYouTubePrivate({ token, request = fetch } = {}) {
  const secret = token?.trim()
  const identified = /^[\w.\-~+/=]{12,4096}$/.test(secret ?? '')
  const auth = (signal, ms) => ({
    headers: { Authorization: 'Bearer ' + secret }, redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(ms)]),
  })
  async function channel(signal) {
    if (!identified) throw new Error('Connect your YouTube OAuth access token locally first. See the README.')
    const r = await request(api + '/youtube/v3/channels?part=snippet&mine=true&maxResults=2', auth(signal, 10_000))
    if (!r.ok) throw new Error('YouTube channel verification failed (HTTP ' + r.status + '). Check your OAuth token and read scope.')
    const data = await r.json()
    const item = data.items?.[0]
    if (data.items?.length !== 1 || data.nextPageToken || !/^UC[\w-]{22}$/.test(item?.id ?? '') ||
        typeof item?.snippet?.title !== 'string') throw new Error('The token must identify exactly one YouTube channel.')
    return { id: item.id, name: item.snippet.title.slice(0, 120) }
  }
  async function upload({ clip, title, channelId, root }, signal) {
    if (!title || title.length > 100 || /[<>\p{Cc}]/u.test(title)) throw new Error('Choose a title of up to 100 characters without angle brackets.')
    const verified = await channel(signal)
    if (verified.id !== channelId) throw new Error('The YouTube channel changed. Prepare the upload again.')
    const current = await inspectUploadFile(clip.file, root)
    for (const k of ['file', 'size', 'mtime', 'inode', 'dev']) if (current[k] !== clip[k]) {
      throw new Error('The file changed after preview. Prepare the upload again.')
    }
    const handle = await open(clip.file, 'r')
    try {
      const info = await handle.stat()
      if (info.size !== clip.size || info.mtimeMs !== clip.mtime || info.ino !== clip.inode || info.dev !== clip.dev) {
        throw new Error('The file changed after preview. Prepare the upload again.')
      }
      const init = auth(signal, 12_000)
      const r = await request(api + '/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
        ...init, method: 'POST', headers: { ...init.headers, 'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Length': String(clip.size), 'X-Upload-Content-Type': 'video/mp4' },
        body: JSON.stringify({ snippet: { title, categoryId: '22' }, status: { privacyStatus: 'private' } }),
      })
      if (!r.ok) throw new Error('YouTube did not start the upload (HTTP ' + r.status + ').')
      const url = allowedUploadURL(r.headers.get('location'))
      if (!url) throw new Error('YouTube did not return a trusted upload URL.')
      const put = auth(signal, 85_000)
      let saved
      try {
        saved = await request(url, {
          ...put, method: 'PUT', duplex: 'half',
          headers: { ...put.headers, 'Content-Type': 'video/mp4', 'Content-Length': String(clip.size) },
          body: handle.createReadStream({ autoClose: false, start: 0, end: clip.size - 1 }),
        })
      } catch {
        throw new Error('The upload result could not be verified. Check YouTube Studio before trying again.')
      }
      if (!saved.ok) throw new Error('YouTube did not confirm the upload (HTTP ' + saved.status + '). Check Studio before retrying.')
      const data = await saved.json()
      if (!/^[\w-]{11}$/.test(data.id ?? '') || data.status?.privacyStatus !== 'private' ||
          data.snippet?.channelId !== channelId) throw new Error('YouTube returned an unexpected result. Check YouTube Studio before retrying.')
      return { url: 'https://studio.youtube.com/video/' + data.id + '/edit' }
    } finally { await handle.close() }
  }
  return { channel, upload }
}
