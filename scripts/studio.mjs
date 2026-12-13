import { createStudio } from '../bridge/studio.mjs'
import { spawn } from 'node:child_process'

const studio = createStudio()
const action = process.argv[2] || 'render'
try {
  if (!['demo', 'store', 'setup', 'render'].includes(action))
    throw Error('Choose setup, render, store or demo.')
  const { answer, path } = await studio(action)
  console.log(answer)
  if (process.platform === 'win32' && path) {
    const open = spawn('explorer.exe', [path], { stdio: 'ignore', detached: true })
    open.on('error', () => console.log('Open the folder above in Explorer.'))
    open.unref()
  }
} catch (err) {
  console.error(err.message)
  process.exitCode = 1
}
