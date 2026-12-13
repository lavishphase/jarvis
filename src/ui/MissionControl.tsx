import { useEffect, useRef, useState } from 'react'
import { ask } from '../lib/bridge'
import { useStore } from '../store'
import { ExperimentDesk } from './ExperimentDesk'
import './mission.css'
type Job = {
  id: string
  kind: string
  state: string
  step: string
  due: number
  folder: string
  log: string[]
}
const recipes = [
  ['demo', 'Sample business', '2000', 'Fictional quotes. Budget in INR. No model required.'],
  [
    'dropshipping',
    'Business launch',
    '2000',
    'Budget in INR. Use products.csv and optional market.csv in JARVIS-Studio / Input. Run the demo to get templates.',
  ],
  [
    'plan',
    'Planner + critic',
    'Plan a week of study',
    'Two local Ollama roles and a final review. Drafts only.',
  ],
  [
    'content',
    'Content campaign',
    'Canvas tote | Inside zip pocket',
    'Title | Detail. Creates a 12-second text reel, two covers, hooks and a month of ideas.',
  ],
  ['shorts', 'Long video to shorts', '3', 'Number of cuts from 1 to 30. Put source.mp4 in Studio Input.'],
  ['broll', 'B-roll montage', 'desk lamp', 'Match keywords to local clip filenames in Studio Input.'],
  [
    'dub',
    'Narrated video',
    'en-US Your narration here',
    'Windows voice locale and supplied text. Replaces the audio in a copy of source.mp4.',
  ],
  ['bot', 'Telegram starter', 'ShopHelper', 'Project name. Generates and tests a fixed starter offline.'],
  ['app', 'Tracker website', 'My tasks', 'Title for a single-page tracker. No hosting.'],
  ['ceo', 'Daily sales report', 'now', 'Use orders.csv from the store template in JARVIS / store-inbox.'],
  [
    'research',
    'Competitor research',
    '',
    'Supply up to 3 public HTTPS links separated by spaces. Requests those pages online, extracts price mentions only. Disabled in Offline mode.',
  ],
  [
    'vision',
    'Screenshot review',
    'Explain this error',
    'Put screen.png in Studio Input. Requires a local vision model.',
  ],
  ['doctor', 'Laptop checks', 'now', 'Check video binaries and JavaScript syntax in bridge modules.'],
  ['search', 'Find documents', 'invoice', 'Search Studio Input and JARVIS / Documents by name and text.'],
  ['backup', 'Snapshot', 'now', 'Create verified copies of up to 60 Studio text files.'],
  ['restore', 'Recover copies', '', 'Enter a backup ID. Recovery leaves originals unchanged.'],
  ['translate', 'Translation', 'Hindi | How are you?', 'Target language and text. Requires local Ollama.'],
  ['proposal', 'Freelance proposal', '', 'Client brief and your actual skills. Requires local Ollama.'],
  ['support', 'Customer reply', '', 'Customer question and confirmed policies. Local Ollama draft only.'],
  [
    'personality',
    'Styled response',
    'Friendly Hinglish | Explain inventory',
    'Tone and request. Requires local Ollama.',
  ],
  ['review', 'Code review', '', 'Paste a short snippet without secrets. Local Ollama, no execution.'],
]
const active = (j: Job) => j.state === 'queued' || j.state === 'running'
function notify(j: Job) {
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      new Notification('JARVIS · ' + j.kind, { body: j.state + ' · ' + j.id })
    } catch {
      /* in-page status remains */
    }
  }
}
export function MissionControl() {
  const [choice, pick] = useState(0)
  const [style, customise] = useState(() => {
    try {
      return localStorage.getItem('jarvis.personality') || 'Friendly Hinglish'
    } catch {
      return 'Friendly Hinglish'
    }
  })
  const [kind, , initial, hint] = recipes[choice]
  const [goal, set] = useState(initial)
  const [delay, schedule] = useState('0')
  const [jobs, list] = useState<Job[]>([])
  const [status, show] = useState('')
  const [lab, toggle] = useState(false)
  const [busy, wait] = useState(false)
  const [alerts, enable] = useState(false)
  const prior = useRef<Job[]>([])
  const lock = useRef(false)
  const online = Boolean(import.meta.env.VITE_JARVIS_DESKTOP_TOKEN)
  const phase = useStore((s) => s.phase)
  async function query(command = 'mission dashboard') {
    if (lock.current || !online) return
    lock.current = true
    if (command !== 'mission dashboard') wait(true)
    const request = (text: string) => ask(text, { onText: () => {}, onTool: () => {} }, 'service')
    try {
      if (command !== 'mission dashboard') show((await request(command)).text)
      const response = await request('mission dashboard')
      const data = JSON.parse(response.text) as Job[]
      for (const j of data)
        if (alerts && !active(j) && prior.current.some((x) => x.id === j.id && active(x))) notify(j)
      prior.current = data
      list(data)
    } catch {
      show('Mission bridge unavailable. Start Apps or Desktop mode.')
    } finally {
      lock.current = false
      wait(false)
    }
  }
  useEffect(() => {
    if (lab || !['offline', 'listening', 'dormant'].includes(phase)) return
    void query()
    const timer = setInterval(() => {
      if (!document.hidden) void query()
    }, 2500)
    return () => clearInterval(timer)
  }, [lab, alerts, phase])
  const favourite = recipes
    .map((r, i) => ({ i, n: jobs.filter((j) => j.state === 'done' && j.kind === r[0]).length }))
    .sort((a, b) => b.n - a.n)[0]
  return (
    <>
      <div className="hub-row">
        <h2>{lab ? 'Local experiments' : 'Mission Control'}</h2>
        <button onClick={() => toggle(!lab)}>{lab ? 'Back to queue' : 'Open lab'}</button>
      </div>
      {lab ? (
        <ExperimentDesk />
      ) : (
        <>
          <p>
            Runs on this computer while JARVIS is open and the laptop is awake. Goals are saved locally. No
            automatic payments, publication or messages.
          </p>
          <div className="hub-columns">
            <section>
              {favourite.n >= 2 && (
                <button
                  onClick={() => {
                    pick(favourite.i)
                    set(recipes[favourite.i][2])
                  }}
                >
                  Frequent choice · {recipes[favourite.i][1]} ({favourite.n} completed)
                </button>
              )}
              <label>
                Mission
                <select
                  aria-label="Mission"
                  value={choice}
                  onChange={(e) => {
                    const n = Number(e.target.value)
                    pick(n)
                    set(recipes[n][2])
                    show('')
                  }}
                >
                  {recipes.map((r, i) => (
                    <option key={r[0]} value={i}>
                      {r[1]}
                    </option>
                  ))}
                </select>
              </label>
              <p>{hint}</p>
              {['plan', 'personality', 'proposal', 'support'].includes(kind) && (
                <label>
                  Saved writing style
                  <input
                    maxLength={80}
                    value={style}
                    onChange={(e) => {
                      customise(e.target.value)
                      try {
                        localStorage.setItem('jarvis.personality', e.target.value)
                      } catch {
                        /* local session */
                      }
                    }}
                  />
                </label>
              )}
              <label>
                Input
                <input
                  aria-label="Mission input"
                  value={goal}
                  maxLength={900}
                  onChange={(e) => set(e.target.value)}
                />
              </label>
              <label>
                Start in minutes
                <input
                  type="number"
                  min={0}
                  max={1440}
                  step={1}
                  value={delay}
                  onChange={(e) => schedule(e.target.value)}
                />
              </label>
              <div className="hub-actions">
                <button
                  className="primary"
                  disabled={
                    !online || busy || !goal.trim() || !/^\d{1,4}$/.test(delay) || Number(delay) > 1440
                  }
                  onClick={() =>
                    void query(
                      'mission in ' +
                        delay +
                        ' min ' +
                        kind +
                        ' ' +
                        (['plan', 'personality', 'proposal', 'support'].includes(kind) ? style + ' | ' : '') +
                        goal.trim(),
                    )
                  }
                >
                  Queue mission
                </button>
                {typeof Notification !== 'undefined' && (
                  <button
                    onClick={async () => {
                      if (alerts) {
                        enable(false)
                        return
                      }
                      const ok = (await Notification.requestPermission()) === 'granted'
                      enable(ok)
                      if (!ok) show('Browser alerts unavailable. View progress in the queue.')
                    }}
                  >
                    {alerts ? 'Mute alerts' : 'Enable alerts'}
                  </button>
                )}
              </div>
              <p
                role="status"
                style={{
                  overflowWrap: 'anywhere',
                  whiteSpace: 'pre-wrap',
                  maxHeight: '38vh',
                  overflow: 'auto',
                }}
              >
                {online ? status : 'Use Start-JARVIS-Apps.cmd for the local queue.'}
              </p>
              {status.startsWith('Local preview') &&
                /^http:\/\/127\.0\.0\.1:\d+\/[a-f0-9-]+$/.test(status.split(' ').at(-1) ?? '') && (
                  <a href={status.split(' ').at(-1)} target="_blank" rel="noreferrer">
                    View local website
                  </a>
                )}
            </section>
            <section>
              <h3>Local queue · {jobs.filter(active).length} active</h3>
              {!jobs.length && (
                <p>
                  Try the sample business to create a private dashboard, supplier comparison and draft store
                  files.
                </p>
              )}
              {jobs.map((j) => (
                <article key={j.id} className="mission-job">
                  <small>
                    {j.kind} / {j.id} · {j.state}
                  </small>
                  <p>{j.state === 'queued' ? new Date(j.due).toLocaleString() : j.step}</p>
                  <details>
                    <summary>Steps and folder</summary>
                    <ol>
                      {j.log.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ol>
                    <p>{j.folder}</p>
                  </details>
                  <div className="hub-actions">
                    <button
                      disabled={busy}
                      onClick={() => void query('mission ' + (active(j) ? 'cancel' : 'retry') + ' ' + j.id)}
                    >
                      {active(j) ? 'Cancel' : 'Run again'}
                    </button>
                    {['done', 'partial'].includes(j.state) && (
                      <button disabled={busy} onClick={() => void query('mission result ' + j.id)}>
                        Read result
                      </button>
                    )}
                    {['demo', 'app', 'dropshipping'].includes(j.kind) &&
                      ['done', 'partial'].includes(j.state) && (
                        <button disabled={busy} onClick={() => void query('mission preview ' + j.id)}>
                          Deploy locally · 15 min
                        </button>
                      )}
                    <button
                      onClick={() =>
                        navigator.clipboard
                          ?.writeText(j.folder)
                          .then(() => show('Folder path copied.'))
                          .catch(() => show(j.folder))
                      }
                    >
                      Copy path
                    </button>
                  </div>
                </article>
              ))}
            </section>
          </div>
        </>
      )}
    </>
  )
}
