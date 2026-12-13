import { memo, useEffect, useState } from 'react'
import { BRIDGE_WS_URL } from '../config'
import { useStore } from '../store'
import './reactor.css'

type Vitals = { cpu: number | null; cores: number; ram: number[]; storage: number[] | null; up: number }
const shortcuts = [
  { i: 2, label: 'Voice', target: '.voice-access' },
  { i: 5, label: 'Apps', target: '.apps-access' },
  { i: 18, label: 'Learn', target: '.learn-access' },
  { i: 21, label: '3D', target: '.layout-switch' },
]
const ticks = (length: number) => Array.from({ length }, (_, i) => i)
const pct = (a: number[]) => Math.round(100 * (1 - a[0] / a[1]))
const gb = (v: number) => (v / 1073741824).toFixed(1)
const pad = (v: number) => String(v).padStart(2, '0')
const clock = (s: number) =>
  pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(Math.floor(s) % 60)
function useVitals() {
  const [values, set] = useState<Vitals[]>([])
  useEffect(() => {
    const key = import.meta.env.VITE_JARVIS_DESKTOP_TOKEN
    const url = new URL(BRIDGE_WS_URL, location.href)
    if (
      !/^[a-f0-9]{48}$/.test(key ?? '') ||
      url.protocol !== 'ws:' ||
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    )
      return
    let ws: WebSocket,
      timer = 0,
      done = false
    function open() {
      ws = new WebSocket(new URL('/ws?hud=1', url), 'jarvis-desktop.' + key)
      ws.onmessage = (e) => {
        const data = JSON.parse(e.data)
        if (data.type === 'vitals') set((v) => [...v.slice(-69), data])
      }
      ws.onclose = () => {
        if (!done) {
          set([])
          timer = window.setTimeout(open, 5000)
        }
      }
    }
    open()
    return () => {
      done = true
      clearTimeout(timer)
      ws.close()
    }
  }, [])
  return values
}

const Core = memo(function Core() {
  return (
    <svg className="reactor-art" viewBox="-300 -300 600 600" aria-hidden="true">
      <defs>
        <radialGradient id="shell">
          <stop stopColor="#094579" />
          <stop offset=".59" stopColor="#021323" />
          <stop offset=".79" stopColor="#063269" />
          <stop offset=".93" stopColor="#001021" />
          <stop offset="1" stopColor="#19c6ff" />
        </radialGradient>
        <radialGradient id="cell">
          <stop stopColor="white" />
          <stop offset=".5" stopColor="#f2ffff" />
          <stop offset=".78" stopColor="#94edff" />
          <stop offset="1" stopColor="#327fbd" />
        </radialGradient>
        <linearGradient id="edge" x2="0" y2="1">
          <stop stopColor="#c4ffff" />
          <stop offset=".18" stopColor="#18eaff" />
          <stop offset=".48" stopColor="#01aaff" />
          <stop offset=".8" stopColor="#05eeff" />
          <stop offset="1" stopColor="#b7ffff" />
        </linearGradient>
        <filter id="blur" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
      </defs>
      <g fill="none" stroke="#65ceff">
        <circle r="286" strokeDasharray="145 20 4 80 200 110" opacity=".5" />
        <g className="rt-spin">
          <circle r="279" strokeWidth="6" strokeDasharray="88 428 30 3 9 5" opacity=".36" />
          <circle r="269" strokeWidth="8" pathLength="360" strokeDasharray=".32 2.68" opacity=".65" />
          <circle r="265" strokeWidth="11" pathLength="360" strokeDasharray="1 29" stroke="#defaff" />
        </g>
        <circle r="251" strokeWidth="1.5" strokeDasharray="266 10 70 60" />
        <circle r="244" strokeDasharray="2 5" />
        <circle r="226" stroke="#84d7ff" opacity=".55" />
        <circle r="211" strokeWidth="26" pathLength="360" strokeDasharray="14 1" stroke="#082339" />
        <circle r="211" strokeWidth="26" pathLength="360" strokeDasharray=".25 14.75" />
        <circle r="197" />
        <circle r="190" strokeWidth="8" opacity=".4" stroke="#00adff" />
        <circle r="181" strokeWidth="2" stroke="#00edff" fill="url(#shell)" />
        <circle r="171" stroke="#abf5ff" strokeWidth="7" strokeDasharray="1 3" />
        <circle r="162" strokeWidth="4" stroke="#e5ffff" />
        <circle r="155" strokeWidth="9" strokeDasharray="15 7" className="rt-spin reverse" stroke="#dbffff" />
      </g>
      {ticks(12).map((i) => (
        <g key={i} transform={'rotate(' + i * 30 + ')'}>
          <path
            d="M-29 -139 Q0 -146 29 -139 L19 -96 L-19 -96Z"
            fill="url(#cell)"
            stroke="#01172d"
            strokeWidth="4"
          />
          <path d="M-18 -148 H18 M-9 -235 H9" stroke="#fff" strokeWidth="2" />
          <path d="M-3 -255 L0 -247 L3 -255" fill="#c3f9ff" />
        </g>
      ))}
      <path
        id="rt-tri"
        d="M-125 -73 H125 L0 144Z"
        fill="#01214a"
        stroke="#00132b"
        strokeWidth="32"
        strokeLinejoin="round"
      />
      <g fill="none" strokeLinejoin="round">
        <path d="M-111 -64 H111 L0 128Z" stroke="#00cfff" strokeWidth="29" filter="url(#blur)" />
        <path d="M-111 -64 H111 L0 128Z" stroke="url(#edge)" strokeWidth="22" />
        <path d="M-111 -64 H111 L0 128Z" stroke="#88fbff" strokeWidth="3" />
        <circle r="46" stroke="#009ee8" strokeWidth="3" strokeDasharray="2 3" />
        <circle r="41" stroke="#90fdff" strokeDasharray="52 12" className="rt-spin" />
        <circle r="36" stroke="#7cffff" fill="url(#shell)" />
      </g>
      {ticks(24)
        .filter((i) => !shortcuts.some((a) => a.i === i))
        .map((i) => (
          <text
            key={i}
            textAnchor="middle"
            transform={'rotate(' + (i * 15 + 7.5) + ') translate(0 -209)'}
            fontSize="6.5"
            fill="#bcf2ff"
          >
            {String(i * 15).padStart(3, '0')}°
          </text>
        ))}
    </svg>
  )
})

function Graph({ values }: { values: number[] }) {
  const step = 200 / Math.max(1, values.length - 1)
  const points = values
    .map((n, i) => [200 - (values.length - 1 - i) * step, 49 - n * 0.47].join(','))
    .join(' ')
  return (
    <svg className="rt-chart" viewBox="0 0 200 50" preserveAspectRatio="none" aria-hidden="true">
      {values.length > 0 && (
        <>
          <polygon
            points={'200,50 ' + (200 - (values.length - 1) * step) + ',50 ' + points}
            fill="#218de080"
          />
          <polyline
            points={points}
            fill="none"
            stroke="#8cfaff"
            strokeWidth="1.3"
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}
    </svg>
  )
}
function Meter({ value }: { value: number }) {
  return (
    <div className="rt-meter">
      <i style={{ width: value + '%' }} />
    </div>
  )
}
function Panels() {
  const history = useVitals(),
    v = history.at(-1)
  const [now, setNow] = useState(new Date())
  const [levels, setLevels] = useState<number[]>([])
  const phase = useStore((s) => s.phase)
  const connected = useStore((s) => s.connected)
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    const pulse = setInterval(
      () => setLevels((l) => [...l.slice(-47), Math.min(1, useStore.getState().level)]),
      80,
    )
    return () => {
      clearInterval(id)
      clearInterval(pulse)
    }
  }, [])
  const ram = v?.ram,
    disk = v?.storage
  return (
    <>
      <aside className="rt-side rt-left">
        <section>
          <h3>
            Processor <b>{v?.cpu != null ? v.cpu + '%' : '—'}</b>
          </h3>
          <Graph values={history.flatMap((h) => (h.cpu == null ? [] : [h.cpu]))} />
          <small>
            Logical cores <strong>{v?.cores || navigator.hardwareConcurrency || '—'}</strong>
          </small>
        </section>
        <section>
          <h3>
            Memory <b>{ram ? pct(ram) + '%' : '—'}</b>
          </h3>
          <Graph values={history.map((h) => pct(h.ram))} />
          <Meter value={ram ? pct(ram) : 0} />
          <small>
            Available <strong>{ram ? gb(ram[0]) + ' / ' + gb(ram[1]) + ' GiB' : '—'}</strong>
          </small>
        </section>
        <section>
          <h3>
            Storage <b>{disk ? pct(disk) + '%' : '—'}</b>
          </h3>
          <Meter value={disk ? pct(disk) : 0} />
          <small>
            Free space <strong>{disk ? gb(disk[0]) + ' GiB' : '—'}</strong>
          </small>
          <small>
            Uptime <strong>{v ? clock(v.up) : '—'}</strong>
          </small>
        </section>
      </aside>
      <aside className="rt-side rt-right">
        <section>
          <h3>
            Local time <b>{now.toLocaleDateString('en-GB', { weekday: 'short' })}</b>
          </h3>
          <time>
            {pad(now.getHours())}:{pad(now.getMinutes())}
            <em>:{pad(now.getSeconds())}</em>
          </time>
          <small>
            {now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
            <strong>
              {Intl.DateTimeFormat().resolvedOptions().timeZone.split('/').pop()?.replaceAll('_', ' ')}
            </strong>
          </small>
        </section>
        <section>
          <h3>
            Audio signal <b>{Math.round((levels.at(-1) ?? 0) * 100)}%</b>
          </h3>
          <div className="rt-wave">
            {ticks(48).map((i) => (
              <i key={i} style={{ height: 3 + 94 * (levels.at(i - 48) ?? 0) + '%' }} />
            ))}
          </div>
          <small>
            Channel{' '}
            <strong>{phase === 'speaking' ? 'Output' : phase === 'offline' ? 'Standby' : 'Input'}</strong>
          </small>
        </section>
        <section>
          <h3>
            System links <b>{v ? 'Live' : 'Idle'}</b>
          </h3>
          <small>
            Telemetry <strong>{v ? 'Local' : 'Unavailable'}</strong>
          </small>
          <small>
            Services <strong>{pad(connected.length)}</strong>
          </small>
          <small>
            Session <strong>{clock(performance.now() / 1000)}</strong>
          </small>
        </section>
      </aside>
    </>
  )
}

export function Reactor({ onTalk }: { onTalk: () => void }) {
  const phase = useStore((s) => s.phase)
  const level = useStore((s) => s.level)
  const state = phase === 'offline' ? 'Initialise' : phase === 'dormant' ? 'Standby' : phase
  return (
    <main className="rt" data-phase={phase}>
      <svg className="rt-lines" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">
        {[1, -1].map((x) =>
          [1, -1].map((y) => (
            <g key={x + ',' + y} transform={'translate(500 300) scale(' + x + ' ' + y + ')'}>
              <path
                d="M105 -100 L257 -160 H510 M138 -99 L272 -148 H485 M145 -42 L264 -67 H488 M198 0 H510"
                fill="none"
                stroke="#208dce"
                strokeWidth=".8"
              />
              <path d="M105 -103 L257 -163 H500" fill="none" stroke="#72deff" strokeWidth="1.2" />
              <circle cx="257" cy="-163" r="3" fill="#bcfaff" />
            </g>
          )),
        )}
      </svg>
      <div className="rt-top">
        <strong>J.A.R.V.I.S.</strong>
        <span>USER &nbsp; / &nbsp; LAVISH</span>
      </div>
      <div className="rt-center">
        <Core />
        {shortcuts.map(({ i, label, target }) => {
          const a = ((i * 15 + 7.5) * Math.PI) / 180
          return (
            <button
              key={i}
              className="rt-key"
              style={{ left: 50 + 35.1 * Math.sin(a) + '%', top: 50 - 35.1 * Math.cos(a) + '%' }}
              onClick={() => document.querySelector<HTMLButtonElement>(target)?.click()}
            >
              {label}
            </button>
          )
        })}
        <button
          className="rt-talk"
          onClick={onTalk}
          disabled={phase === 'boot'}
          aria-label={phase === 'offline' ? 'Initialise JARVIS' : 'Talk to JARVIS'}
        >
          <span style={{ boxShadow: '0 0 ' + (16 + level * 55) + 'px #00eaff' }}>
            {phase === 'offline' ? '⏻' : Math.round(level * 100) + '%'}
          </span>
        </button>
      </div>
      <Panels />
      <div className="rt-state">
        <b>{state}</b>
        <span>
          {phase === 'offline'
            ? 'Click core or press space'
            : phase === 'dormant'
              ? 'Say “Hey Jarvis”'
              : 'J.A.R.V.I.S.'}
        </span>
      </div>
    </main>
  )
}
