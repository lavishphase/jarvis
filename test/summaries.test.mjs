import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, realpath, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { saveSummary } from '../bridge/summaries.mjs'

test('saves a UTF-8 summary only in workspace/summaries', async () => {
  const workspace = await mkdtemp(join(tmpdir(), 'jarvis-summary-'))
  try {
    const path = await saveSummary({ workspace, filename: 'Unit 1 Notes', content: 'Complete summary.\nKey point: coordination.' })
    assert.equal(path, join(await realpath(workspace), 'summaries', 'Unit 1 Notes.txt'))
    assert.equal(await readFile(path, 'utf8'), 'Complete summary.\nKey point: coordination.\n')
  } finally {
    await rm(workspace, { recursive: true, force: true })
  }
})

test('refuses traversal, invalid names, empty content and overwrites', async () => {
  const workspace = await mkdtemp(join(tmpdir(), 'jarvis-summary-'))
  try {
    await assert.rejects(saveSummary({ workspace, filename: '../outside', content: 'x' }))
    await assert.rejects(saveSummary({ workspace, filename: 'CON', content: 'x' }))
    await assert.rejects(saveSummary({ workspace, filename: 'valid', content: ' ' }))
    await saveSummary({ workspace, filename: 'same', content: 'first' })
    await assert.rejects(saveSummary({ workspace, filename: 'same', content: 'second' }), { code: 'EEXIST' })
  } finally {
    await rm(workspace, { recursive: true, force: true })
  }
})

test('refuses a summaries symlink that escapes the workspace', async () => {
  const workspace = await mkdtemp(join(tmpdir(), 'jarvis-summary-'))
  const outside = await mkdtemp(join(tmpdir(), 'jarvis-outside-'))
  try {
    await symlink(outside, join(workspace, 'summaries'), 'junction')
    await assert.rejects(saveSummary({ workspace, filename: 'escape', content: 'x' }), /inside the JARVIS workspace/)
  } finally {
    await rm(workspace, { recursive: true, force: true })
    await rm(outside, { recursive: true, force: true })
  }
})
