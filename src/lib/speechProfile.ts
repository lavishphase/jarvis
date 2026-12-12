export type SpeechProfile = {
  language: string
  pitch: number
  rate: number
  engine: 'system' | 'configured'
  voices: Record<string, string>
}
export const defaults: SpeechProfile = {
  language: 'hinglish',
  pitch: 0.87,
  rate: 0.92,
  engine: 'system',
  voices: {},
}
const key = 'jarvis.speech.v1'
export const speechChange = 'jarvis-speech-change'
export function canonical(tag: string) {
  if (tag === 'hinglish') return tag
  try {
    return Intl.getCanonicalLocales(tag.trim().replaceAll('_', '-'))[0] || ''
  } catch {
    return ''
  }
}
export function micLocale(p: SpeechProfile) {
  return p.language === 'hinglish' ? 'en-IN' : p.language
}
export function sanitize(value: Partial<SpeechProfile>): SpeechProfile {
  const limited = (n: number | undefined, f: number, l: number, h: number) =>
    typeof n === 'number' && Number.isFinite(n) ? Math.min(h, Math.max(l, n)) : f
  return {
    language: canonical(String(value?.language ?? '')) || defaults.language,
    pitch: limited(value?.pitch, defaults.pitch, 0.65, 1.3),
    rate: limited(value?.rate, defaults.rate, 0.65, 1.35),
    engine: value?.engine === 'configured' ? 'configured' : 'system',
    voices: Object.fromEntries(
      Object.entries(value?.voices ?? {}).filter(([k, v]) => canonical(k) && typeof v === 'string'),
    ) as Record<string, string>,
  }
}
let profile = defaults
try {
  profile = sanitize(JSON.parse(localStorage.getItem(key) ?? '{}'))
} catch {
  /* session only */
}
export function speechProfile() {
  return profile
}
export function saveSpeech(value: SpeechProfile) {
  profile = sanitize(value)
  let saved = true
  try {
    localStorage.setItem(key, JSON.stringify(profile))
  } catch {
    saved = false
  }
  window.dispatchEvent(new Event(speechChange))
  return saved
}
export const languages =
  'en-IN hi-IN en-GB en-US bn-IN ta-IN te-IN mr-IN gu-IN pa-IN kn-IN ml-IN or-IN as-IN ur-IN ne-NP sa-IN sd-IN si-LK es-ES es-MX fr-FR de-DE it-IT pt-BR pt-PT ru-RU zh-CN zh-TW yue-HK ja-JP ko-KR ar-SA fa-IR he-IL tr-TR th-TH vi-VN id-ID ms-MY fil-PH nl-NL pl-PL uk-UA el-GR sv-SE no-NO da-DK fi-FI cs-CZ ro-RO hu-HU sk-SK sr-RS hr-HR bg-BG ca-ES sw-KE af-ZA am-ET km-KH my-MM lo-LA ka-GE hy-AM uz-UZ az-AZ'.split(
    ' ',
  )
const scripts: [RegExp, string][] = [
  [/\p{Script=Devanagari}/u, 'hi-IN'],
  [/\p{Script=Bengali}/u, 'bn-IN'],
  [/\p{Script=Tamil}/u, 'ta-IN'],
  [/\p{Script=Telugu}/u, 'te-IN'],
  [/\p{Script=Gujarati}/u, 'gu-IN'],
  [/\p{Script=Gurmukhi}/u, 'pa-IN'],
  [/\p{Script=Kannada}/u, 'kn-IN'],
  [/\p{Script=Malayalam}/u, 'ml-IN'],
  [/\p{Script=Oriya}/u, 'or-IN'],
  [/\p{Script=Hiragana}|\p{Script=Katakana}/u, 'ja-JP'],
  [/\p{Script=Hangul}/u, 'ko-KR'],
  [/\p{Script=Han}/u, 'zh-CN'],
  [/\p{Script=Arabic}/u, 'ar-SA'],
  [/\p{Script=Hebrew}/u, 'he-IL'],
  [/\p{Script=Cyrillic}/u, 'ru-RU'],
  [/\p{Script=Greek}/u, 'el-GR'],
  [/\p{Script=Thai}/u, 'th-TH'],
  [/\p{Script=Sinhala}/u, 'si-LK'],
  [/\p{Script=Myanmar}/u, 'my-MM'],
  [/\p{Script=Khmer}/u, 'km-KH'],
  [/\p{Script=Georgian}/u, 'ka-GE'],
]
export function spokenLocale(text: string, p: SpeechProfile) {
  if (p.language !== 'hinglish') return p.language
  return scripts.find(([pattern]) => pattern.test(text))?.[1] ?? 'en-IN'
}
export type VoiceInfo = Pick<SpeechSynthesisVoice, 'lang' | 'name' | 'voiceURI' | 'localService'>
export function ranked<T extends VoiceInfo>(voices: T[], locale: string, preferred?: string) {
  const language = locale.split('-')[0]
  const rank = (v: T) => {
    const name = v.name.toLowerCase()
    return (
      (preferred && (preferred === v.voiceURI || preferred === v.name) ? 1000 : 0) +
      (canonical(v.lang) === locale ? 100 : 0) +
      (/natural|neural|premium|enhanced/.test(name) ? 40 : 0) +
      (/\b(male|prabhat|madhur|ravi|hemant|david|ryan|daniel|george|guy|andrew|arjun)\b/.test(name)
        ? 32
        : 0) +
      (v.localService ? 4 : 0)
    )
  }
  return voices.filter((v) => canonical(v.lang).split('-')[0] === language).sort((a, b) => rank(b) - rank(a))
}
export function configureSpeech(
  u: SpeechSynthesisUtterance,
  p: SpeechProfile,
  voices: SpeechSynthesisVoice[],
) {
  const locale = spokenLocale(u.text, p)
  const v = ranked(voices, locale, p.voices[locale])[0]
  if (v) u.voice = v
  u.lang = v?.lang ?? locale
  u.pitch = p.pitch
  u.rate = p.rate
}
export const wakeName =
  /(?:\b(?:jarvis|jarvys|jervis|jarvis's|travis|jarviss|java's|jarv)\b(?!'s)|जार्विस|जारविस|जार्वीस|जार्विश|जॉर्विस)/i
export const normalizeSpeech = (s: string) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}' ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

// Exact phrases only. A question about a voice setting remains a normal chat turn.
export function voiceAction(input: string, p: SpeechProfile) {
  const s = normalizeSpeech(input)
  let next: SpeechProfile = { ...p, engine: 'system' }
  let answer = ''
  if (
    /^(?:speak slower|slow down|(?:thoda |aur )?(?:dheere|dhire|slow) bolo|(?:थोड़ा |और )?धीरे बोलो)$/.test(s)
  ) {
    next.rate -= 0.08
    answer = 'Theek hai, ab dheere bolunga.'
  } else if (
    /^(?:speak faster|speed up voice|(?:thoda |aur )?(?:tez|fast) bolo|(?:थोड़ा |और )?तेज बोलो)$/.test(s)
  ) {
    next.rate += 0.08
    answer = 'Theek hai, ab thoda tez bolunga.'
  } else if (
    /^(?:deeper voice|make your voice deeper|(?:awaaz|awaz|voice) (?:thodi )?(?:heavy|deep|bhaari) (?:karo|kar do)|आवाज़? (?:थोड़ी )?भारी करो)$/.test(
      s,
    )
  ) {
    next.pitch -= 0.06
    answer = 'Voice pitch updated.'
  } else if (/^(?:normal voice|reset voice|voice normal karo|आवाज़? सामान्य करो)$/.test(s)) {
    next = { ...next, pitch: defaults.pitch, rate: defaults.rate }
    answer = 'Normal pitch and speed restored.'
  } else if (/^(?:hinglish mode|switch to hinglish|हिंग्लिश मोड)$/.test(s)) {
    next.language = 'hinglish'
    answer = 'Hinglish mode ready hai.'
  } else if (/^(?:hindi mode|switch to hindi|हिंदी मोड|हिन्दी मोड)$/.test(s)) {
    next.language = 'hi-IN'
    answer = 'हिंदी मोड तैयार है।'
  } else if (/^(?:english mode|switch to english|इंग्लिश मोड)$/.test(s)) {
    next.language = 'en-IN'
    answer = 'English mode is ready.'
  } else return null
  return { next: sanitize(next), answer }
}

export function hindiShortcut(input: string) {
  const map: Record<string, string> = {
    'कैलकुलेटर खोलो': 'open calculator',
    'कैलकुलेटर खोल दो': 'open calculator',
    'नोटपैड खोलो': 'open notepad',
    'नोटपैड खोल दो': 'open notepad',
    'फाइल एक्सप्लोरर खोलो': 'open file explorer',
    'फ़ाइल एक्सप्लोरर खोलो': 'open file explorer',
    'ऐप्स की लिस्ट दिखाओ': 'list apps',
    'आज के काम': 'desk today',
    'आज का प्लान': 'desk today',
    'मेरे नोट्स दिखाओ': 'desk list note',
    'मेरे टास्क दिखाओ': 'task list',
    'टूल्स दिखाओ': 'tools',
  }
  const key = normalizeSpeech(input)
  return Object.hasOwn(map, key) ? map[key] : input
}
