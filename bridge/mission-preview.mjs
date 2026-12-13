import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { lstat, readFile } from 'node:fs/promises'
import { join } from 'node:path'

export function previews() {
  let current
  return async function preview(root, job) {
    if (!['app', 'demo', 'dropshipping'].includes(job.kind) || !['done', 'partial'].includes(job.state))
      throw Error('Choose a finished app or shop mission.')
    const base = join(root, job.id)
    if (!(await lstat(base)).isDirectory()) throw Error('Invalid mission folder.')
    const file = join(base, job.kind === 'app' ? 'index.html' : 'catalogue.html')
    const info = await lstat(file)
    if (!info.isFile() || info.nlink !== 1 || info.size > 1500000) throw Error('Invalid site file.')
    const html = await readFile(file)
    const path = '/' + randomUUID()
    const host = '127.0.0.1'
    const server = createServer((req, res) => {
      if (
        req.method !== 'GET' ||
        req.url !== path ||
        req.headers.host !== host + ':' + server.address()?.port
      ) {
        res.writeHead(404)
        res.end()
        return
      }
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy':
          "sandbox allow-scripts; default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      })
      res.end(html)
    })
    await new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, host, resolve)
    })
    current?.close()
    current = server
    const end = setTimeout(() => server.close(), 900000)
    end.unref()
    server.once('close', () => clearTimeout(end))
    server.unref()
    return { answer: 'Local preview for 15 minutes · http://' + host + ':' + server.address().port + path }
  }
}
