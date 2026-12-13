import { useEffect, useRef, useState } from 'react'
import { ask, interrupt } from '../lib/bridge'
import { useStore } from '../store'
import { reportInfo } from '../../shared/services.mjs'
import './commands.css'

declare const __JARVIS_COMMANDS__: string[][]
const entries = [
  ['Mission status','mission list'],
  ['Mission demo','mission demo 2000'],
  ['Business mission','mission dropshipping 2000'],
  ['Plan a mission','mission plan '],
  ['Generate shorts','mission shorts 3'],
  ['Local health checks','mission doctor'],
  ['Daily briefing', 'Aaj ka kya update hai?'],
  ['Open tasks', 'desk list todo'],
  ['Task summary', 'desk report'],
  ['Study plan', 'study plan'],
  ['Flashcards', 'study help'],
  ['Study stats', 'study stats'],
  ['New note', 'desk note add: '],
  ['New task', 'desk todo add: '],
  ['Set a goal', 'desk goal add: '],
  ['Prepare Studio', 'studio setup'],
  ['Create video', 'final video bana do'],
  ['Store drafts', 'dropshipping pack'],
  ['Sample reel', 'studio demo'],
  ['SEO tools', 'service find SEO'],
  ['Learning help', 'skills help'],
  ...Array.from(reportInfo.keys(), (name) => [name + ' report', 'service report ' + name]),
]
export function Commands() {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [text, set] = useState('')
  const [result, show] = useState('')
  const [busy, wait] = useState(false)
  const [previous, remember] = useState('')
  const phase = useStore((s) => s.phase)
  const ready = ['offline', 'dormant', 'listening'].includes(phase)
  const cancelled = useRef(false)
  function open() {
    if (!ready || document.querySelector('dialog[open]')) return
    dialog.current?.showModal()
    input.current?.focus()
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.key.toLowerCase() === 'k' &&
        (e.ctrlKey || e.metaKey) &&
        ready &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        open()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const q = text.trim().toLowerCase().replaceAll('-', ' ')
  const options = [...entries, ...__JARVIS_COMMANDS__].filter((pair) =>
    pair.join(' ').toLowerCase().replaceAll('-', ' ').includes(q),
  )
  async function run() {
    const command = text.trim()
    if (!command || busy) return
    cancelled.current = false
    remember(command)
    show('Working…')
    wait(true)
    try {
      const response = await ask(command, {
        onText: () => {},
        onTool: (name) => show('Running ' + name + '…'),
      })
      if (!cancelled.current) show(response.text || 'Done.')
    } catch (e) {
      if (!cancelled.current) show(e instanceof Error ? e.message : 'Command unavailable.')
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <button className="cmd-access" onClick={open} disabled={!ready} title="Commands (Ctrl + K)">
        COMMANDS
      </button>
      <dialog
        ref={dialog}
        className="voice-panel cmd-window"
        onCancel={(e) => {
          if (busy) e.preventDefault()
        }}
      >
        <header>
          <div>
            <small>J.A.R.V.I.S. / TEXT</small>
            <h2>Commands</h2>
          </div>
          <button disabled={busy} onClick={() => dialog.current?.close()}>
            Close
          </button>
        </header>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void run()
          }}
        >
          <input
            ref={input}
            aria-label="Type or find a command"
            placeholder="Type a request or search tools…"
            disabled={busy}
            value={text}
            onChange={(e) => set(e.target.value)}
            maxLength={7500}
          />
          {busy ? (
            <button
              type="button"
              onClick={() => {
                cancelled.current = true
                interrupt()
                show('Stopped waiting. Check any action already started.')
              }}
            >
              Stop
            </button>
          ) : (
            <button disabled={!text.trim()}>Run</button>
          )}
        </form>
        <small>
          {import.meta.env.VITE_JARVIS_OFFLINE === '1'
            ? 'Local mode'
            : 'General questions use the configured AI provider'}{' '}
          · Review examples before running.
        </small>
        {result && (
          <div role="status" className="cmd-answer">
            <b>{previous}</b>
            <div>{result}</div>
          </div>
        )}
        <p>
          {options.length} matches ·{' '}
          <a href="/tools.html" target="_blank" rel="noreferrer">
            All tools
          </a>
        </p>
        <div className="cmd-grid">
          {options.slice(0, 30).map(([label, command]) => (
            <button
              key={command}
              disabled={busy}
              onClick={() => {
                set(command)
                input.current?.focus()
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </dialog>
    </>
  )
}
