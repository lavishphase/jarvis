import { mkdir, mkdtemp, open, readdir, writeFile, lstat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createInterface } from 'node:readline/promises'
import { compileFlow, recipes, runFlow } from '../public/flows.mjs'

async function inbox(root) {
  const dir = join(root, 'batch-inbox')
  await mkdir(dir, { recursive: true })
  if (!(await lstat(dir)).isDirectory()) throw Error('Use a regular batch-inbox directory.')
  return dir
}
export async function runFiles(root, spec) {
  compileFlow(spec)
  const dir = await inbox(root)
  const files = (await readdir(dir, { withFileTypes: true })).filter(
    (f) => f.isFile() && /\.(?:txt|md|json|tsv|csv|srt|vtt)$/i.test(f.name),
  )
  if (!files.length || files.length > 100) throw Error('Put 1–100 text files directly in ' + dir)
  const output = await mkdtemp(join(root, 'batch-output-'))
  const ext =
    {
      'srt-to-vtt': 'vtt',
      'srt-draft': 'srt',
      'tsv-json': 'json',
      'json-lines': 'jsonl',
      'tsv-markdown': 'md',
    }[spec.split('>').at(-1).trim().toLowerCase()] || 'txt'
  const results = []
  for (const [i, f] of files.entries()) {
    try {
      const path = join(dir, f.name)
      const st = await lstat(path)
      if (!st.isFile() || st.nlink !== 1 || st.size > 30000) throw Error('Use a regular file up to 30 KB.')
      const handle = await open(path, 'r')
      let text
      try {
        const opened = await handle.stat()
        if (!opened.isFile() || opened.ino !== st.ino || opened.dev !== st.dev || opened.size !== st.size)
          throw Error('Input changed')
        const data = Buffer.alloc(st.size)
        const { bytesRead } = await handle.read(data, 0, data.length, 0)
        if (bytesRead !== st.size || data.includes(0)) throw Error('Unreadable text')
        text = new TextDecoder('utf8', { fatal: true }).decode(data)
      } finally {
        await handle.close()
      }
      const { result } = runFlow(spec, text.trimEnd())
      const file = String(i + 1).padStart(3, '0') + '-result.' + ext
      await writeFile(join(output, file), result, { flag: 'wx' })
      results.push({ source: f.name, file })
    } catch (e) {
      results.push({ source: f.name, error: e.message })
    }
  }
  await writeFile(join(output, 'report.json'), JSON.stringify({ spec, results }, null, 2), { flag: 'wx' })
  return { output, results }
}
async function main() {
  const root = join(homedir(), 'JARVIS')
  const dir = await inbox(root)
  console.log(
    'Put copies of your input files in ' + dir + '\nAll supported files there will be processed locally.',
  )
  recipes.forEach(([name], i) => console.log(i + 1, name))
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try {
    const choice = (await rl.question('Recipe number or custom steps > ')).trim()
    const recipe = recipes[Number(choice) - 1]
    const spec = recipe?.[1] ?? choice
    compileFlow(spec)
    console.log(spec)
    if (recipe) console.log('Example input:\n' + recipe[2])
    if ((await rl.question('Type RUN to process the inbox > ')).trim() !== 'RUN') return
    const { results, output } = await runFiles(root, spec)
    console.log(
      results.filter((r) => r.file).length +
        ' of ' +
        results.length +
        ' files processed. See report.json in ' +
        output,
    )
  } finally {
    rl.close()
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })
}
