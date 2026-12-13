import { MissionControl } from './MissionControl'
import { useRef, useState } from 'react'
import { services, reportInfo, searchServices, type Service } from '../../shared/services.mjs'
import { analyse, samples, codEstimate, readTable, type Analysis } from '../../shared/service-analysis.mjs'
import { ask } from '../lib/bridge'
import { useStore } from '../store'
import './app-hub.css'

const groups = [...new Set<string>(services.map((s: { group: string }) => s.group))]
const offline = import.meta.env.VITE_JARVIS_OFFLINE === '1'
const enabled = Boolean(import.meta.env.VITE_JARVIS_DESKTOP_TOKEN)
const tabs = ['Directory', 'CSV reports', 'COD calculator', 'Campaign links', 'Studio', 'Missions']
function download(name: string, text: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 15000)
}
function CsvReports() {
  const [mode, choose] = useState('Social media')
  const [data, fill] = useState('')
  const [column, pick] = useState('')
  const [error, fail] = useState('')
  const [report, set] = useState<Analysis | null>(null)
  const [from, setFrom] = useState('')
  const epoch = useRef(0)
  const file = useRef<HTMLInputElement>(null)
  function change(text: string, label = 'Pasted data') {
    epoch.current++
    fill(text)
    set(null)
    fail('')
    pick('')
    setFrom(label)
  }
  async function load(f: File) {
    change('', f.name)
    const id = epoch.current
    if (f.size > 2_000_000) {
      fail('Choose a file up to 2 MB.')
      return
    }
    try {
      const text = await f.text()
      if (epoch.current === id) change(text, f.name)
    } catch {
      if (epoch.current === id) fail('The file could not be opened.')
    }
  }
  let headers: string[] = []
  if (mode === 'Custom' && data)
    try {
      headers = readTable(data).headers
    } catch {
      /* show parsing error when run */
    }
  return (
    <div className="hub-columns">
      <section>
        <h2>Analyse an export</h2>
        <p>
          Processed in this browser. Remove personal details and total rows first. Use one currency per file.
        </p>
        <label>
          Report type
          <select
            value={mode}
            onChange={(e) => {
              choose(e.target.value)
              change('', '')
              if (file.current) file.current.value = ''
            }}
          >
            {Object.keys(samples).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          CSV or TSV file
          <input
            ref={file}
            type="file"
            accept=".csv,.tsv,.txt"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void load(f)
            }}
          />
        </label>
        <label>
          Data · {from}
          <textarea
            value={data}
            rows={6}
            maxLength={2000000}
            onChange={(e) => change(e.target.value)}
            placeholder={samples[mode].split('\n')[0]}
          />
        </label>
        {mode === 'Custom' && (
          <label>
            Numeric column
            <select
              value={column}
              onChange={(e) => {
                pick(e.target.value)
                set(null)
              }}
            >
              <option value="">Choose a column</option>
              {headers.map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </label>
        )}
        <div className="hub-actions">
          <button
            className="primary"
            onClick={() => {
              try {
                set(analyse(mode, data, column))
                fail('')
              } catch (e) {
                fail((e as Error).message)
                set(null)
              }
            }}
          >
            Analyse
          </button>
          <button onClick={() => change(samples[mode], 'Sample data')}>Load example</button>
          <button onClick={() => download('jarvis-template.csv', samples[mode].split('\n')[0] + '\n')}>
            Template
          </button>
        </div>
      </section>
      <section aria-live="polite">
        <h2>Results</h2>
        {error ? (
          <p>{error}</p>
        ) : report ? (
          <>
            <small>
              {report.count} rows · {from}
            </small>
            <div className="hub-stats">
              {Object.entries(report.stats).map(([k, v]) => (
                <div key={k}>
                  {k}
                  <strong>{v}</strong>
                </div>
              ))}
            </div>
            <h3>Top rows · {report.metric}</h3>
            {report.ranked.map((r, i) => (
              <div className="hub-row" key={i}>
                <span>{r.title}</span>
                <b>{r.value}</b>
              </div>
            ))}
            <p>{report.tip}</p>
            <button
              onClick={() =>
                download('jarvis-report.json', JSON.stringify({ mode, from, ...report }, null, 2))
              }
            >
              Save report
            </button>
          </>
        ) : (
          <p>
            Load the example to see the expected columns. For other exports, use Custom to analyse a numeric
            column.
          </p>
        )}
      </section>
    </div>
  )
}
function COD() {
  const [values, set] = useState(['799', '300', '65', '55', '25', '100', '20'])
  let stats
  try {
    stats = codEstimate(values.map((v) => (v.trim() ? Number(v) : NaN)))
  } catch {
    /* incomplete form */
  }
  return (
    <div className="hub-columns">
      <section>
        <h2>Cash on delivery</h2>
        <p>Editable example values in INR per dispatched order.</p>
        {[
          'Selling price',
          'Product cost',
          'Forward shipping',
          'Return shipping',
          'Delivery fee on success',
          'Advertising per shipment',
          'Return to origin (%)',
        ].map((label, i) => (
          <label className="hub-row" key={label}>
            {label}
            <input
              type="number"
              min="0"
              value={values[i]}
              onChange={(e) => set(values.map((v, n) => (n === i ? e.target.value : v)))}
            />
          </label>
        ))}
      </section>
      <section aria-live="polite">
        <h2>Estimated contribution</h2>
        {stats ? (
          <div className="hub-stats">
            <div>
              Per shipment<strong>₹{stats.expected}</strong>
            </div>
            <div>
              Before advertising<strong>₹{stats.breakEven}</strong>
            </div>
          </div>
        ) : (
          <p>Check amounts and enter an RTO rate between 0 and 100%.</p>
        )}
        <p>
          Assumes returned inventory can be resold. Forward shipping and ads apply to every shipment, return
          shipping only to failed deliveries. Excludes tax, damage and fixed overheads.
        </p>
      </section>
    </div>
  )
}
function Campaign() {
  const [v, set] = useState(['', 'instagram', 'social', 'launch'])
  let link = ''
  try {
    const u = new URL(v[0])
    if (u.protocol === 'https:' && !u.username && !u.password && v.slice(1).every((x) => x.trim())) {
      ;['utm_source', 'utm_medium', 'utm_campaign'].forEach((k, i) => u.searchParams.set(k, v[i + 1].trim()))
      link = u.href
    }
  } catch {
    /* incomplete URL */
  }
  return (
    <div className="hub-columns">
      <section>
        <h2>Campaign link builder</h2>
        {['Public HTTPS landing page', 'Traffic source', 'Medium', 'Campaign'].map((label, i) => (
          <label key={label}>
            {label}
            <input value={v[i]} onChange={(e) => set(v.map((x, n) => (n === i ? e.target.value : x)))} />
          </label>
        ))}
      </section>
      <section>
        <h2>Tagged URL</h2>
        <p>{link || 'Enter a public store or website address. Keep private links out of campaigns.'}</p>
        {link && <button onClick={() => download('campaign-link.txt', link)}>Save link</button>}
      </section>
    </div>
  )
}
function Directory() {
  const [group, setGroup] = useState('All')
  const [term, search] = useState('')
  const [fav, mark] = useState<string[]>(() => {
    try {
      const x = JSON.parse(localStorage.getItem('jarvis.apps') || '[]')
      return Array.isArray(x) ? x : []
    } catch {
      return []
    }
  })
  const [busy, wait] = useState(false)
  const [output, show] = useState('')
  const hits: Service[] = searchServices(term).filter(
    (s: Service) =>
      group === 'All' ||
      (group === 'Favourites'
        ? fav.includes(s.name)
        : group === 'API reports'
          ? reportInfo.has(s.name)
          : s.group === group),
  )
  function toggle(name: string) {
    const next = fav.includes(name) ? fav.filter((x) => x !== name) : [...fav, name]
    mark(next)
    try {
      localStorage.setItem('jarvis.apps', JSON.stringify(next))
    } catch {
      /* session only */
    }
  }
  async function run(name: string) {
    if (busy) return
    wait(true)
    show('Requesting ' + name + '…')
    try {
      const r = await ask('service report ' + name, { onText: () => {}, onTool: () => {} }, 'service')
      show(r.text || 'No report returned.')
    } catch {
      show('Report bridge unavailable. Open Start-JARVIS-Apps.cmd.')
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <div className="hub-filter">
        <input
          type="search"
          aria-label="Find a service"
          placeholder="Search YouTube, Shopify, SEO…"
          value={term}
          onChange={(e) => search(e.target.value)}
        />
        <select aria-label="Category" value={group} onChange={(e) => setGroup(e.target.value)}>
          {['All', 'Favourites', 'API reports', ...groups].map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <small>
          {hits.length} / {services.length}
        </small>
      </div>
      <p className="hub-note">
        {offline
          ? 'Offline mode · online reports and website links disabled.'
          : 'Open site launches the website. API reports need separate access. Only clicking Run report requests account data.'}
      </p>
      {output && (
        <div role="status" className="hub-feedback">
          {output} {!busy && <button onClick={() => show('')}>Dismiss</button>}
        </div>
      )}
      <div className="hub-directory">
        {hits.map((s) => {
          const info = reportInfo.get(s.name)
          return (
            <article key={s.name}>
              <div className="hub-row">
                <small>{s.group}</small>
                <button
                  className="hub-star"
                  aria-label={'Favourite ' + s.name}
                  aria-pressed={fav.includes(s.name)}
                  onClick={() => toggle(s.name)}
                >
                  {fav.includes(s.name) ? '★' : '☆'}
                </button>
              </div>
              <h3>{s.name}</h3>
              <p>{s.description}</p>
              {info && (
                <details>
                  <summary>API report · setup</summary>
                  <p>{info[0]}</p>
                  <p>{info[1] ? 'Set in .env.local and restart · ' + info[1] : 'No account token needed.'}</p>
                </details>
              )}
              <div className="hub-actions">
                {!offline && (
                  <a href={s.url} target="_blank" rel="noopener noreferrer">
                    Open site ↗
                  </a>
                )}
                {info && (
                  <button
                    disabled={!enabled || busy || (offline && s.name !== 'Ollama')}
                    onClick={() => void run(s.name)}
                  >
                    Run report
                  </button>
                )}
                {!info && <small>Website only</small>}
              </div>
            </article>
          )
        })}
      </div>
      {!hits.length && <p>No matching services. Try All categories or change the search.</p>}
    </>
  )
}
function Studio() {
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  async function run(command: string) {
    setBusy(true)
    setStatus('Working locally… Keep JARVIS open until the export finishes.')
    try {
      const r = await ask(command, { onText: () => {}, onTool: () => {} }, 'service')
      setStatus(r.text)
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Studio unavailable')
    } finally {
      setBusy(false)
    }
  }
  const actions = [
    ['studio setup', 'Create folders'],
    ['studio demo', 'Try sample'],
    ['final video', 'Export MP4 + drafts'],
    ['store pack', 'Store drafts only'],
  ]
  return (
    <div className="hub-columns">
      <section>
        <h2>Video &amp; dropshipping</h2>
        <p>
          Create folders once. Put up to eight clips in <b>%USERPROFILE%\JARVIS-Studio\Input</b>. Optional
          files include music.mp3, logo.png and captions.srt.
        </p>
        <p>
          Copy products-example.csv from the parent folder into Input as products.csv and replace the sample
          rows. Use one SKU per product and repeat it to compare suppliers.
        </p>
        <div className="hub-actions">
          {actions.map(([cmd, label]) => (
            <button key={cmd} disabled={!enabled || busy} onClick={() => void run(cmd)}>
              {label}
            </button>
          ))}
        </div>
        {!enabled && <p>Start JARVIS Apps or Desktop for local exports.</p>}
        <p role="status" style={{ overflowWrap: 'anywhere' }}>
          {status}
        </p>
      </section>
      <section>
        <h2>What you get</h2>
        <p>
          One vertical video using all selected clips and the first product. With only products.csv, Studio
          builds a silent animated text ad. The sample ignores your files.
        </p>
        <p>
          Every export has its own folder. Open final.mp4, cover.jpg or edit.mlt. Clip projects also include
          rough-cut.mlt with individual cuts. Video needs FFmpeg and ffprobe.
        </p>
        <p>
          Store drafts include estimated contribution after COD returns, a local preview and Shopify and
          WooCommerce CSV files for review. Nothing is posted or purchased.
        </p>
      </section>
    </div>
  )
}
export function AppHub({ standalone = false }: { standalone?: boolean }) {
  const d = useRef<HTMLDialogElement>(null)
  const phase = useStore((s) => s.phase)
  const [tab, choose] = useState(
    standalone && import.meta.env.VITE_JARVIS_MISSIONS === '1' ? tabs[5] : tabs[0],
  )
  const [open, setOpen] = useState(standalone)
  const content = (
    <>
      <div className="hub-header">
        <div>
          <small>J.A.R.V.I.S. / APPS</small>
          <h1>Growth & business</h1>
        </div>
        {!standalone && <button onClick={() => d.current?.close()}>Done</button>}
      </div>
      <nav>
        {tabs.map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => choose(t)}>
            {t}
          </button>
        ))}
      </nav>
      {open && (
        <div className="hub-body">
          {tab === tabs[5] && <MissionControl />}
          <div hidden={tab !== tabs[0]}>
            <Directory />
          </div>
          <div hidden={tab !== tabs[1]}>
            <CsvReports />
          </div>
          <div hidden={tab !== tabs[2]}>
            <COD />
          </div>
          <div hidden={tab !== tabs[3]}>
            <Campaign />
          </div>
          <div hidden={tab !== tabs[4]}>
            <Studio />
          </div>
        </div>
      )}
    </>
  )
  if (standalone) return <main className="hub hub-full">{content}</main>
  return (
    <>
      <button
        className="apps-access"
        disabled={!['offline', 'dormant', 'listening'].includes(phase)}
        onClick={() => {
          setOpen(true)
          d.current?.showModal()
        }}
      >
        APPS
      </button>
      <dialog
        className="hub voice-panel"
        ref={d}
        aria-label="Growth and business apps"
        onClose={() => setOpen(false)}
      >
        {content}
      </dialog>
    </>
  )
}
