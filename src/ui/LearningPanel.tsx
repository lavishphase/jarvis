import { useRef, useState } from 'react'
import { ask } from '../lib/bridge'
import { useStore } from '../store'
import './learning.css'

const demos = [
  ['Examples', 'train price: 2 => 25; 3 => 35; 10 => 105'],
  ['Shortcut', 'jab main bolu study time tab calculator kholo'],
  ['Teach a reply', 'seekho revision mantra matlab bolo Pehle concepts, phir practice.'],
  ['Find a workflow', 'khud seekho scores matlab mock test trends'],
  ['Try a new input', 'test skill 20'],
  ['Use a saved skill', 'skill price 8'],
  ['Inspect', 'show skill price'],
  ['Forget', 'forget skill price'],
]
export function LearningPanel() {
  const ref = useRef<HTMLDialogElement>(null)
  const [command, setCommand] = useState(demos[0][1])
  const [result, setResult] = useState('Choose a template, change the example and press Send.')
  const [busy, setBusy] = useState(false)
  const phase = useStore((s) => s.phase)
  const enabled = Boolean(import.meta.env.VITE_JARVIS_DESKTOP_TOKEN)
  async function send(text: string) {
    if (!text.trim() || busy || !enabled) return
    setBusy(true)
    try {
      const response = await ask(text, { onText: () => {}, onTool: () => {} }, true)
      setResult(response.text || 'No result. Please try again.')
    } catch {
      setResult('Learning bridge unavailable. Check the Desktop or Offline launcher.')
    } finally {
      setBusy(false)
    }
  }
  if (!['offline', 'dormant', 'listening'].includes(phase)) return null
  return (
    <>
      <button className="learn-access" onClick={() => ref.current?.showModal()}>
        LEARN
      </button>
      <dialog className="voice-panel learn-panel" ref={ref} aria-label="Teach JARVIS">
        <header>
          <div>
            <small>J.A.R.V.I.S. / LOCAL</small>
            <h2>Teach a skill</h2>
          </div>
          <button onClick={() => ref.current?.close()}>Done</button>
        </header>
        {!enabled ? (
          <p>Launch Start-JARVIS-Offline.cmd or Start-JARVIS-Desktop.cmd to save personal skills.</p>
        ) : (
          <>
            <p>
              Teach by example or name a tool. Skills stay on this computer. Keep passwords and access keys
              out of lessons.
            </p>
            <div className="lesson-options">
              {demos.map(([title, text]) => (
                <button key={title} disabled={busy} onClick={() => setCommand(text)}>
                  {title}
                </button>
              ))}
            </div>
            <label>
              Lesson or command
              <textarea
                rows={3}
                maxLength={8000}
                value={command}
                onChange={(e) => setCommand(e.target.value)}
              />
            </label>
            <div className="lesson-options">
              <button disabled={busy || !command.trim()} onClick={() => void send(command)}>
                Send
              </button>
              <button disabled={busy} onClick={() => void send('save skill')}>
                Save skill
              </button>
              <button disabled={busy} onClick={() => void send('cancel skill')}>
                Cancel
              </button>
              <button disabled={busy} onClick={() => void send('my skills')}>
                My skills
              </button>
            </div>
            <pre aria-live="polite">{busy ? 'Working…' : result}</pre>
            <p>
              Test a proposed rule with “test skill 20” before saving. For desktop actions, initialise JARVIS
              and use the saved name by voice to review the task.
            </p>
          </>
        )}
        <p>
          Close this panel for voice input. Try “Jarvis, seekho marks matlab exam score”, then “skill marks 40
          10 4 1”.
        </p>
      </dialog>
    </>
  )
}
