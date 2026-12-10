import { createSdkMcpServer, tool } from '@anthropic-ai/claude-agent-sdk'
import { mkdir, open, realpath } from 'node:fs/promises'
import { basename, isAbsolute, join, relative } from 'node:path'
import { z } from 'zod'

const MAX_SUMMARY_BYTES = 2 * 1024 * 1024
const SAFE_NAME = /^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,119}$/u

/**
 * Save a finished document summary into one fixed folder in JARVIS's workspace.
 * No arbitrary path is accepted, and existing files are never overwritten.
 */
export async function saveSummary({ workspace, filename, content }) {
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('The summary is empty.')
  }
  if (Buffer.byteLength(content, 'utf8') > MAX_SUMMARY_BYTES) {
    throw new Error('The summary is too large to save (maximum 2 MB).')
  }

  const raw = String(filename ?? '').trim().replace(/\.txt$/i, '')
  if (
    !raw ||
    raw !== basename(raw) ||
    raw.includes('/') ||
    raw.includes('\\') ||
    !SAFE_NAME.test(raw) ||
    /[. ]$/.test(raw) ||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(raw)
  ) {
    throw new Error('Use a simple summary filename without a folder path.')
  }

  const root = await realpath(workspace)
  const dir = join(root, 'summaries')
  await mkdir(dir, { recursive: true })
  const realDir = await realpath(dir)
  const rel = relative(root, realDir)
  if (rel !== 'summaries' || isAbsolute(rel) || rel.startsWith('..')) {
    throw new Error('The summaries folder must remain inside the JARVIS workspace.')
  }

  const path = join(realDir, `${raw}.txt`)
  const handle = await open(path, 'wx', 0o600)
  try {
    await handle.writeFile(content.trimEnd() + '\n', 'utf8')
  } finally {
    await handle.close()
  }
  return path
}

export function summaryServer(workspace) {
  return createSdkMcpServer({
    name: 'jarvis_summaries',
    tools: [
      tool(
        'save_summary',
        'Save a completed PDF or document summary as a UTF-8 .txt file in the fixed JARVIS workspace/summaries folder. Supply a short filename without an extension or path, and the complete summary text. This tool cannot write anywhere else and never overwrites an existing summary.',
        {
          filename: z.string().min(1).max(120),
          content: z.string().min(1).max(MAX_SUMMARY_BYTES),
        },
        async ({ filename, content }) => {
          const path = await saveSummary({ workspace, filename, content })
          return {
            content: [{ type: 'text', text: `Summary saved: ${path}` }],
          }
        },
      ),
    ],
  })
}
