import assert from 'node:assert/strict'
import { readFile, access } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import test from 'node:test'

test('tracks exactly 500 unique targets across 25 areas with honest test evidence', async () => {
  const root = new URL('../', import.meta.url)
  const entries = JSON.parse(await readFile(new URL('docs/feature-catalog.json', root), 'utf8'))
  assert.equal(entries.length, 500)
  assert.equal(new Set(entries.map(e => e.id)).size, 500)
  assert.equal(new Set(entries.map(e => e.title.toLowerCase())).size, 500)
  const areas = new Set(entries.map(e => e.area))
  assert.equal(areas.size, 25)
  for (const a of areas) assert.equal(entries.filter(e => e.area === a).length, 20)
  for (const e of entries) {
    if (e.status === 'repository-tested') {
      assert.match(e.evidence, /^test\/[a-z0-9-]+\.test\.mjs$/)
      await access(new URL(e.evidence, root))
    } else {
      assert.equal(e.status, 'unverified')
      assert.equal(e.evidence, undefined)
    }
  }
  const cmd = spawnSync(process.execPath, ['scripts/features.mjs', '--area', 'Study', '--tested'], { cwd: root, encoding: 'utf8' })
  assert.equal(cmd.status, 0, cmd.stderr)
  assert.match(cmd.stdout, /targets have repository test evidence/)
  assert.match(cmd.stdout, /Persist completed quiz scores/)
  assert.doesNotMatch(cmd.stdout, /unverified|Show CPU activity/)
})
