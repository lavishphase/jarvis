import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
const files = new Map(
  ['tools.html', 'toolkit.mjs', 'dashboard.mjs', 'flows.mjs', 'studio.mjs', 'batch.mjs'].map((file) => [
    '/' + file,
    readFileSync(new URL('../public/' + file, import.meta.url)),
  ]),
)
const server = createServer((req, res) => {
  const file = files.get(req.url)
  if (!file || req.method !== 'GET') {
    res.writeHead(404)
    res.end()
    return
  }
  res.writeHead(200, {
    'Content-Type': req.url.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(file)
})
server.listen(0, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:' + server.address().port + '/tools.html'
  console.log('JARVIS Tools · ' + url + ' · Press Ctrl+C to stop')
  if (process.platform === 'win32')
    spawn('explorer.exe', [url]).on('error', () => console.log('Open the link above.'))
})
