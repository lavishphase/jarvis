import { useEffect, useRef, useState } from 'react'
import {
  canonical,
  configureSpeech,
  defaults,
  languages,
  micLocale,
  ranked,
  saveSpeech,
  speechChange,
  speechProfile,
  type SpeechProfile,
} from '../lib/speechProfile'
import { currentVoiceName } from '../lib/tts'
import { useStore } from '../store'
import './voice-panel.css'

const labels = new Intl.DisplayNames(['en'], { type: 'language' })
function label(tag: string) {
  try {
    return labels.of(tag) ?? tag
  } catch {
    return tag
  }
}
const demo = 'Namaste Lavish. Main ready hoon. Aaj hum kya karein?'
export function VoicePanel() {
  const dialog = useRef<HTMLDialogElement>(null)
  const preview = useRef<SpeechSynthesisUtterance | null>(null)
  const [p, set] = useState(speechProfile)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [sample, setSample] = useState(demo)
  const [tag, setTag] = useState('')
  const [status, report] = useState('')
  const phase = useStore((s) => s.phase)
  const idle = phase === 'offline' || phase === 'dormant'
  useEffect(() => {
    function refresh() {
      set(speechProfile())
      setVoices(window.speechSynthesis?.getVoices() ?? [])
      useStore.getState().setVoice(currentVoiceName())
    }
    refresh()
    window.speechSynthesis?.addEventListener('voiceschanged', refresh)
    window.addEventListener(speechChange, refresh)
    return () => {
      window.removeEventListener(speechChange, refresh)
      window.speechSynthesis?.removeEventListener('voiceschanged', refresh)
    }
  }, [])
  function stop() {
    if (preview.current) {
      preview.current = null
      window.speechSynthesis?.cancel()
    }
  }
  function update(next: SpeechProfile) {
    stop()
    report(saveSpeech(next) ? 'Saved on this device' : 'Saved for this session')
  }
  function choose(language: string) {
    if (!language) {
      report('Enter a language tag such as hi-IN.')
      return
    }
    update({ ...p, language })
    setSample(
      language === 'hinglish'
        ? demo
        : language.startsWith('hi')
          ? 'नमस्ते लविश। मैं तैयार हूँ। आज हम क्या करें?'
          : language.startsWith('en')
            ? 'Hello Lavish. I am ready. What shall we do today?'
            : '',
    )
  }
  function test() {
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
      report('Speech playback unavailable in this browser.')
      return
    }
    stop()
    const u = new SpeechSynthesisUtterance(sample.trim())
    configureSpeech(u, p, voices)
    preview.current = u
    u.onstart = () => {
      if (preview.current === u) report('Playing · ' + (u.voice?.name ?? u.lang))
    }
    u.onend = () => {
      if (preview.current === u) {
        report('Preview complete')
        preview.current = null
      }
    }
    u.onerror = () => {
      if (preview.current === u) {
        report('Playback failed. Try another installed voice.')
        preview.current = null
      }
    }
    report('Loading voice…')
    window.speechSynthesis.resume()
    window.speechSynthesis.speak(u)
  }
  const tags = [...new Set([...languages, ...voices.map((v) => canonical(v.lang)), p.language])].filter(
    (t) => t && t !== 'hinglish',
  )
  const locales = p.language === 'hinglish' ? ['en-IN', 'hi-IN'] : [micLocale(p)]
  return (
    <>
      <button
        className="voice-access"
        onClick={() => {
          report('')
          dialog.current?.showModal()
        }}
        aria-label="Voice settings"
      >
        <span aria-hidden="true">
          {[6, 12, 20, 10, 16, 7].map((n, i) => (
            <i key={i} style={{ height: n }} />
          ))}
        </span>
        VOICE · {p.language === 'hinglish' ? 'HINGLISH' : p.language.toUpperCase()}
      </button>
      <dialog className="voice-panel" ref={dialog} aria-label="Voice settings" onClose={stop}>
        <header>
          <div>
            <small>J.A.R.V.I.S. / AUDIO</small>
            <h2>Voice settings</h2>
          </div>
          <button onClick={() => dialog.current?.close()}>Done</button>
        </header>
        <label>
          Browser mic and playback language
          <select value={p.language} onChange={(e) => choose(e.target.value)}>
            <option value="hinglish">Hinglish · English (India) + Hindi</option>
            {tags.map((t) => (
              <option key={t} value={t}>
                {label(t)} · {t}
              </option>
            ))}
          </select>
        </label>
        <details>
          <summary>Other language code</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              choose(canonical(tag))
            }}
          >
            <input
              aria-label="Language code"
              placeholder="e.g. de-AT"
              value={tag}
              maxLength={45}
              onChange={(e) => setTag(e.target.value)}
            />
            <button>Apply</button>
          </form>
        </details>
        <p>
          Mic · {micLocale(p)}. Hinglish switches playback by script. Language availability depends on your
          device. Browser speech may use the internet.
        </p>
        <label>
          Playback engine
          <select
            value={p.engine}
            onChange={(e) => update({ ...p, engine: e.target.value as SpeechProfile['engine'] })}
          >
            <option value="system">Browser voices · adjustable</option>
            <option value="configured">Configured provider · ElevenLabs or Kokoro if available</option>
          </select>
        </label>
        {p.engine === 'system' ? (
          <>
            {locales.map((locale) => {
              const list = ranked(voices, locale)
              return (
                <label key={locale}>
                  {label(locale)}
                  <select
                    value={p.voices[locale] ?? ''}
                    onChange={(e) => update({ ...p, voices: { ...p.voices, [locale]: e.target.value } })}
                  >
                    <option value="">
                      {list.length ? 'Auto · ' + list[0].name : 'No matching voice listed · browser fallback'}
                    </option>
                    {list.map((v, i) => (
                      <option key={i} value={v.voiceURI || v.name}>
                        {v.name} · {v.lang} · {v.localService ? 'device' : 'online'}
                      </option>
                    ))}
                  </select>
                </label>
              )
            })}
            {(['pitch', 'rate'] as const).map((k) => (
              <label key={k}>
                {k === 'pitch' ? 'Pitch' : 'Speed'} · {p[k].toFixed(2)}
                <input
                  type="range"
                  min=".65"
                  max={k === 'pitch' ? '1.30' : '1.35'}
                  step=".01"
                  value={p[k]}
                  onChange={(e) => update({ ...p, [k]: Number(e.target.value) })}
                />
              </label>
            ))}
            <label>
              Try a phrase
              <input
                maxLength={250}
                placeholder="Type in your selected language"
                value={sample}
                onChange={(e) => setSample(e.target.value)}
              />
            </label>
            <button disabled={!idle || !sample.trim()} onClick={test}>
              Play sample
            </button>{' '}
            <button onClick={stop}>Stop</button>
            {!idle && <p>Preview is available before startup or in standby.</p>}
          </>
        ) : (
          <p>
            Provider settings control this voice. Kokoro handles English. Other languages use browser playback
            when ElevenLabs is unavailable.
          </p>
        )}
        <button
          onClick={() => {
            update(defaults)
            setSample(demo)
          }}
        >
          Reset
        </button>
        <footer role="status">{status}</footer>
      </dialog>
    </>
  )
}
