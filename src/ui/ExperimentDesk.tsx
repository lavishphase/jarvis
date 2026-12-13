import { Gaze } from './Gaze'
import { useEffect, useRef, useState } from 'react'
import { ask } from '../lib/bridge'
import { campaignReport, retentionCheck, cleanClip, extractField } from '../../shared/lab.mjs'
declare const __JARVIS_RECIPES__: string[][]
declare const __JARVIS_COMMANDS__: string[][]
const modes = [
  [
    'Watch & learn',
    'Physics\nMaths\nPhysics',
    'Record the tool steps you choose here. Save after testing. Inputs stay out of the saved recipe.',
  ],
  [
    'Channel & thumbnail comparison',
    'name,previous,views,impressions,clicks,watch_seconds,duration\nA,200,300,3000,220,5400,30\nB,130,230,2200,180,5100,30',
    'Use one row per video or thumbnail test. Enter total watch seconds.',
  ],
  [
    'Retention drops',
    'second,viewers\n0,500\n3,450\n8,240\n20,178',
    'Find the largest audience drops from a retention export.',
  ],
  [
    'Clipboard cleanup',
    '',
    'Paste explicitly. Duplicate lines are removed. Review for secrets before pasting.',
  ],
  [
    'JSON field mapper',
    '{"data":[{"title":"Weekly sales"}]}',
    'Map a field from an exported API response. No requests or credentials.',
  ],
  [
    'Memory map',
    'Study\nPhysics\nChemistry\nBusiness\nVideo\nMarketing',
    'One label per line. Hover over the rotating map to pause.',
  ],
  ['Battery check', '', 'Requires a browser with the Battery API.'],
  [
    'Voice avatar',
    'Haan Lavish, main ready hoon.',
    'A local browser voice animates the avatar while speaking.',
  ],
  [
    'Screen inspection',
    '',
    'Pick a screen or window. One local frame is analysed for contrast and brightness, then discarded.',
  ],
  [
    'Voice challenge',
    '',
    'Speak the displayed phrase. This checks the words only and never unlocks anything. Browser dictation can go online.',
  ],
  ['Eye pointer', '', 'Camera preview only. Frames stay inside this tab.'],
  [
    'Pocket handoff',
    '',
    'Share a task draft using the device share sheet, or download the text and open it on your other device.',
  ],
  [
    'API field connector',
    '{"data":[{"title":"Weekly sales"}]}',
    'Test the field path, then download a JavaScript module for your own JSON responses.',
  ],
]
const recipes = __JARVIS_RECIPES__
const toolnames = __JARVIS_COMMANDS__.map(([, cmd]) => cmd.split(' ')[1])
const key = 'jarvis.lab.recipes.v1'
function download(name: string, value: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([value], { type: 'text/plain' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
function saved(): string[] {
  try {
    const r = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(r) ? r.filter((a) => typeof a === 'string').slice(0, 40) : []
  } catch {
    return []
  }
}
type Mic = {
  start: () => void
  abort: () => void
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void
  onerror: () => void
  lang: string
}
export function ExperimentDesk() {
  const [mode, select] = useState(0)
  const [text, set] = useState(modes[0][1])
  const [out, show] = useState('')
  const [plan, change] = useState('trim-lines > dedupe-lines > checklist')
  const [tool, pick] = useState('trim-lines')
  const [history, remember] = useState(saved)
  const [verified, verify] = useState('')
  const [path, map] = useState('data.0.title')
  const [talking, speak] = useState(false)
  const [busy, wait] = useState(false)
  const [phrase, challenge] = useState('')
  const mic = useRef<Mic | null>(null)
  const live = useRef(true)
  useEffect(
    () => () => {
      live.current = false
      mic.current?.abort()
      if (window.speechSynthesis?.speaking) window.speechSynthesis.cancel()
    },
    [],
  )
  async function run() {
    wait(true)
    show('')
    try {
      if (mode === 0) {
        const result = await ask(
          'mission flow ' + JSON.stringify([plan, text]),
          { onText: () => {}, onTool: () => {} },
          'service',
        )
        const value = JSON.parse(result.text)
        if (!value.ok) throw Error(value.message)
        verify(plan)
        show(value.result)
        return
      }
      if (mode === 1) show(campaignReport(text))
      if (mode === 2) show(retentionCheck(text))
      if (mode === 3) show(cleanClip(text))
      if (mode === 4 || mode === 12) show(extractField(text, path))
      if (mode === 11) {
        const safe = cleanClip(text)
        if (navigator.share) await navigator.share({ title: 'JARVIS draft', text: safe })
        else download('jarvis-handoff.txt', safe)
        show('Handoff prepared. Open the draft on the receiving device.')
      }
      if (mode === 5) show('Rendering the first 12 labels in this tab.')
      if (mode === 6) {
        const n = navigator as Navigator & {
          getBattery?: () => Promise<{ level: number; charging: boolean }>
        }
        if (!n.getBattery) throw Error('Battery API unavailable.')
        const battery = await n.getBattery()
        show(
          Math.round(100 * battery.level) +
            '% · ' +
            (battery.charging
              ? 'Connected to power'
              : battery.level < 0.25
                ? 'Low battery. Plug in before rendering.'
                : 'On battery. Consider delaying video jobs.'),
        )
      }
      if (mode === 7) {
        const voices = window.speechSynthesis?.getVoices().filter((v) => v.localService)
        if (!voices?.length) throw Error('No local voice available. Install Windows speech or retry.')
        const u = new SpeechSynthesisUtterance(text.slice(0, 500))
        u.voice = voices.find((v) => /^(en-IN|hi-IN)$/i.test(v.lang)) || voices[0]
        u.pitch = 0.85
        u.onstart = () => speak(true)
        u.onend = () => speak(false)
        u.onerror = () => {
          speak(false)
          show('Speech unavailable.')
        }
        speechSynthesis.speak(u)
      }
      if (mode === 8) {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
        try {
          if (!live.current) return
          const v = document.createElement('video')
          v.muted = true
          v.srcObject = stream
          await v.play()
          const canvas = document.createElement('canvas')
          canvas.width = 160
          canvas.height = 90
          const ctx = canvas.getContext('2d')!
          ctx.drawImage(v, 0, 0, 160, 90)
          const bytes = ctx.getImageData(0, 0, 160, 90).data
          let total = 0,
            sq = 0
          for (let i = 0; i < bytes.length; i += 4) {
            const l = bytes[i] * 0.2126 + bytes[i + 1] * 0.7152 + bytes[i + 2] * 0.0722
            total += l
            sq += l * l
          }
          const avg = total / 14400
          show(
            v.videoWidth +
              ' × ' +
              v.videoHeight +
              ' · average brightness ' +
              Math.round((100 * avg) / 255) +
              '% · luminance deviation ' +
              Math.round(Math.sqrt(Math.max(0, sq / 14400 - avg ** 2))),
          )
        } finally {
          stream.getTracks().forEach((t) => t.stop())
        }
      }
      if (mode === 9) {
        const w = window as unknown as {
          SpeechRecognition?: new () => Mic
          webkitSpeechRecognition?: new () => Mic
        }
        const Engine = w.SpeechRecognition || w.webkitSpeechRecognition
        if (!Engine) throw Error('Browser speech recognition unavailable.')
        const r = new Engine()
        mic.current = r
        r.lang = 'en-IN'
        const target = ['blue sky', 'silver moon', 'green light'][
          crypto.getRandomValues(new Uint8Array(1))[0] % 3
        ]
        challenge(target)
        r.onresult = (e) => {
          show(
            e.results[0][0].transcript
              .toLowerCase()
              .trim()
              .replace(/[.!?]$/, '') === target
              ? 'Phrase matched.'
              : 'Phrase mismatch.',
          )
          challenge('')
        }
        r.onerror = () => {
          challenge('')
          show('Speech unavailable.')
        }
        r.start()
      }
    } catch (e) {
      show(e instanceof Error ? e.message : 'Unavailable.')
    } finally {
      wait(false)
    }
  }
  const list = history.map((h, i) => ['Saved ' + (i + 1), h, '']).concat(recipes)
  return (
    <div className="hub-columns mission-lab">
      <section>
        <label>
          Experiment
          <select
            aria-label="Experiment"
            disabled={busy || talking || !!phrase}
            value={mode}
            onChange={(e) => {
              const n = Number(e.target.value)
              select(n)
              set(modes[n][1])
              show('')
            }}
          >
            {modes.map(([name], i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <p>{modes[mode][2]}</p>
        {mode === 0 && (
          <>
            <label>
              Recipe library
              <select
                aria-label="Recipe library"
                value=""
                onChange={(e) => {
                  const [, spec, example] = list[Number(e.target.value)]
                  change(spec)
                  if (example) set(example)
                  verify('')
                }}
              >
                <option value="" disabled>
                  Load a recipe…
                </option>
                {list.map(([name, spec], i) => (
                  <option key={i} value={i}>
                    {name} · {spec}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Step
              <select aria-label="Tool step" value={tool} onChange={(e) => pick(e.target.value)}>
                {toolnames.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <div className="hub-actions">
              <button onClick={() => change(plan ? plan + ' > ' + tool : tool)}>Record step</button>
              <button onClick={() => change('')}>Clear steps</button>
            </div>
            <label>
              Workflow
              <input value={plan} onChange={(e) => change(e.target.value)} />
            </label>
          </>
        )}
        {(mode === 4 || mode === 12) && (
          <label>
            Field path
            <input value={path} onChange={(e) => map(e.target.value)} />
          </label>
        )}
        {(mode <= 5 || mode === 7 || mode >= 11) && (
          <label>
            Input
            <textarea maxLength={7500} value={text} onChange={(e) => set(e.target.value)} />
          </label>
        )}
        <div className="hub-actions">
          {mode === 12 && (
            <button
              onClick={() => {
                try {
                  extractField(text, path)
                  download(
                    'jarvis-adapter.mjs',
                    'export function mapResponse(json) { return ' +
                      JSON.stringify(path.split('.')) +
                      '.reduce((obj,key)=>obj!=null&&Object.hasOwn(obj,key)?obj[key]:undefined,json) }\n',
                  )
                } catch {
                  show('Check your path and JSON first.')
                }
              }}
            >
              Download mapper
            </button>
          )}
          {mode !== 10 && (
            <button className="primary" disabled={busy || talking || !!phrase} onClick={() => void run()}>
              {mode === 0 ? 'Test workflow' : 'Run'}
            </button>
          )}
          {mode === 0 && (
            <button
              disabled={!plan || verified !== plan}
              onClick={() => {
                try {
                  const next = [plan, ...history.filter((h) => h !== plan)].slice(0, 40)
                  localStorage.setItem(key, JSON.stringify(next))
                  remember(next)
                  show('Saved steps in this browser.')
                } catch {
                  show('Storage unavailable.')
                }
              }}
            >
              Save recipe
            </button>
          )}
        </div>
      </section>
      <section>
        <h3>{phrase ? 'Say “' + phrase + '”' : 'Result'}</h3>
        {mode === 10 && <Gaze />}
        {mode === 5 && (
          <div className="mission-map">
            <div>
              {text
                .split('\n')
                .slice(0, 12)
                .map((v, i) => (
                  <span
                    key={i}
                    style={{
                      transform:
                        'rotateY(' +
                        i * 47 +
                        'deg) translateZ(100px) translateY(' +
                        ((i % 3) - 1) * 62 +
                        'px)',
                    }}
                  >
                    {v.slice(0, 22)}
                  </span>
                ))}
            </div>
          </div>
        )}
        {mode === 7 && (
          <div className={'mission-avatar ' + (talking ? 'talking' : '')}>
            <i />
          </div>
        )}
        <pre className="mission-result">{out}</pre>
        {out && (
          <button onClick={() => navigator.clipboard.writeText(out).catch(() => show('Copy unavailable.'))}>
            Copy result
          </button>
        )}
      </section>
    </div>
  )
}
