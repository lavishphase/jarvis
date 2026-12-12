import test from 'node:test'
import assert from 'node:assert/strict'
import { tsImport } from 'tsx/esm/api'
const {
  languages,
  defaults,
  micLocale,
  canonical,
  configureSpeech,
  ranked,
  spokenLocale,
  sanitize,
  normalizeSpeech,
  wakeName,
  voiceAction,
  hindiShortcut,
} = await tsImport('../src/lib/speechProfile.ts', import.meta.url)
test('language presets and custom locale validation', () => {
  assert.equal(new Set(languages).size, languages.length)
  for (const tag of languages) assert.equal(canonical(tag), tag)
  assert.equal(canonical('fr_ca'), 'fr-CA')
  assert.equal(canonical('bad code!'), '')
  assert.equal(sanitize({ language: 'bad code!', pitch: 5, rate: -2 }).language, 'hinglish')
  assert.equal(sanitize({ pitch: 5 }).pitch, 1.3)
  assert.equal(sanitize({ rate: -2 }).rate, 0.65)
})
test('Hinglish switches scripts, pinned locales take precedence', () => {
  assert.equal(micLocale(defaults), 'en-IN')
  for (const [text, locale] of [
    ['Hello bhai', 'en-IN'],
    ['आज meeting है', 'hi-IN'],
    ['こんにちは世界', 'ja-JP'],
    ['বাংলা', 'bn-IN'],
    ['中文', 'zh-CN'],
    ['தமிழ்', 'ta-IN'],
    ['ਹੈਲੋ', 'pa-IN'],
  ]) {
    assert.equal(spokenLocale(text, defaults), locale)
  }
  assert.equal(spokenLocale('नमस्कार', { ...defaults, language: 'mr-IN' }), 'mr-IN')
})
test('ranking, manual choice, fallback and adjustable delivery', () => {
  const voices = ['Ordinary', 'Prabhat Natural', 'Madhur'].map((name, i) => ({
    name,
    voiceURI: String(i),
    lang: i === 2 ? 'hi-IN' : 'en-IN',
    localService: true,
  }))
  assert.equal(ranked(voices, 'en-IN')[0].name, 'Prabhat Natural')
  assert.equal(ranked(voices, 'en-IN', '0')[0].name, 'Ordinary')
  const u = { text: 'नमस्ते' }
  configureSpeech(u, defaults, voices)
  assert.equal(u.voice.name, 'Madhur')
  assert.equal(u.pitch, 0.87)
  assert.equal(u.rate, 0.92)
  const f = { text: 'bonjour' }
  configureSpeech(f, { ...defaults, language: 'fr-CA' }, voices)
  assert.equal(f.lang, 'fr-CA')
  assert.equal(f.voice, undefined)
})
test('Unicode input, wake word and exact spoken adjustments', () => {
  assert.equal(normalizeSpeech('हेलो भाई!'), 'हेलो भाई')
  assert.ok(wakeName.test('हे जार्विस, सुनो'))
  assert.ok(wakeName.test('Hey Jarvis'))
  assert.ok(Math.abs(voiceAction('थोड़ा धीरे बोलो।', defaults).next.rate - 0.84) < 1e-8)
  assert.ok(Math.abs(voiceAction('awaaz heavy karo', defaults).next.pitch - 0.81) < 1e-8)
  assert.equal(voiceAction('हिंदी मोड', defaults).next.language, 'hi-IN')
  assert.equal(voiceAction('what is hindi mode?', defaults), null)
  assert.equal(hindiShortcut('कैलकुलेटर खोलो।'), 'open calculator')
  assert.equal(hindiShortcut('कैलकुलेटर खोलो फिर कुछ और'), 'कैलकुलेटर खोलो फिर कुछ और')
})
