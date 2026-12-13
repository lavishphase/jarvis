import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { personalDeskIntent } from '../bridge/personal-desk.mjs'

test('today briefing aliases are exact and local', () => {
  for (const text of ['Aaj ka kya update hai?', 'Jarvis, aaj ka update kya hai', "What's the update for today?"]) {
    assert.equal(personalDeskIntent(text), 'today')
  }
  assert.equal(personalDeskIntent('aaj ka kya update hai and send mail'), null)
})

test('Windows PowerShell parses and compiles the wake helper without opening a mic',
  { skip: process.platform !== 'win32' }, () => {
    const file = fileURLToPath(new URL('../scripts/windows-wake.ps1', import.meta.url))
    const r = spawnSync('powershell.exe', [
      '-NoLogo', '-NoProfile', '-NonInteractive', '-STA',
      '-ExecutionPolicy', 'RemoteSigned', '-File', file, '-Action', 'Check',
    ], { encoding: 'utf8', timeout: 45_000 })
    assert.ifError(r.error)
    assert.equal(r.status, 0, r.stderr)
    assert.match(r.stdout, /microphone not opened/)
  })
