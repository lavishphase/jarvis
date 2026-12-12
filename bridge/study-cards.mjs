import {randomInt} from 'node:crypto'

export const CARD_LIMIT = 350
export const STUDY_HISTORY_LIMIT = 60
const intervals = [1, 3, 7, 14, 30, 60]
const field = (s, max) => typeof s === 'string' && s.trim().length > 0 && s.length <= max
const dateKey = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  .map((n, i) => String(n).padStart(i ? 2 : 4, '0')).join('-')
const future = (now, days) => {
  const date = new Date(now)
  date.setDate(date.getDate() + days)
  return dateKey(date)
}
const normalize = (s) => s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')
const answer = (text, changed = false) => ({ text, changed })
const head = (card) => `[${card.id}] ${card.topic} · ${card.question}`
export const studyHelp = [
  'study add: Topic | Question | Answer',
  'study from note ID: Topic · use Term :: Definition in the note',
  'study due [Topic] · study next [Topic] · study stats [Topic]',
  'study check ID: Your answer · study reveal ID',
  'study rate ID again|good · study plan MINUTES [Topic]',
  'study quiz COUNT [Topic] · study answer: YOUR ANSWER',
  'study quiz skip · study quiz stop',
  'study results · study weak · study week',
  'study help',
].join('\n')

export function validCards(cards, dateValid) {
  if (!Array.isArray(cards) || cards.length > CARD_LIMIT) return false
  const seen = new Set()
  return cards.every((card) => {
    if (!card || typeof card.id !== 'string' || !/^[0-9a-f]{8}$/.test(card.id) || seen.has(card.id)
      || !field(card.topic, 60) || !field(card.question, 300) || !field(card.answer, 1000)
      || !dateValid(card.due) || !Number.isInteger(card.stage) || card.stage < 0 || card.stage > intervals.length) return false
    seen.add(card.id)
    return true
  })
}

export function validStudyHistory(history, dateValid) {
  return Array.isArray(history) && history.length <= STUDY_HISTORY_LIMIT &&
    history.every(result => result && dateValid(result.date) &&
      Array.isArray(result.attempts) && result.attempts.length >= 1 && result.attempts.length <= 15 &&
      result.attempts.every(a => a && field(a.topic, 60) && ['exact', 'different', 'skipped'].includes(a.outcome)))
}

function studyAnalytics(op, history, now) {
  const format = attempts => {
    const count = name => attempts.filter(a => a.outcome === name).length
    return `${count('exact')}/${attempts.length} exact · ${count('different')} different wording · ${count('skipped')} skipped`
  }
  if (op === 'week') {
    const today = dateKey(now)
    const cutoff = future(now, -6)
    const recent = history.filter(r => r.date >= cutoff && r.date <= today)
    return `Last 7 local days (${cutoff} to ${today}) · ${recent.length} completed quizzes\n` +
      (recent.length ? format(recent.flatMap(r => r.attempts)) : 'No completed quizzes in this period.')
  }
  if (!history.length) return 'No completed quizzes yet. Try study quiz 5 [Topic].'
  if (op === 'results') return 'Recent completed quizzes\n' + history.slice(-10).reverse()
    .map(r => r.date + ' · ' + format(r.attempts)).join('\n')
  const groups = new Map()
  for (const a of history.flatMap(r => r.attempts)) {
    const key = normalize(a.topic)
    const g = groups.get(key) ?? { topic: a.topic.replace(/\s+/g, ' '), review: 0, total: 0 }
    g.total++
    if (a.outcome !== 'exact') g.review++
    groups.set(key, g)
  }
  const list = [...groups.values()].filter(g => g.review).sort((a, b) =>
    b.review / b.total - a.review / a.total || b.review - a.review || a.topic.localeCompare(b.topic))
  return list.length ? 'Topics to review · different wording is not necessarily wrong\n' +
    list.slice(0, 10).map(g => `${g.topic}: ${g.review}/${g.total} different or skipped`).join('\n')
    : 'No different answers or skips in your saved quiz results.'
}

export function runStudy(cmd, state, clock, makeId) {
  if (/^help$/i.test(cmd)) return answer(studyHelp)
  const now = clock()
  const today = dateKey(now)
  const cards = state.cards ?? []
  if (/^(results|weak|week)$/i.test(cmd)) return answer(studyAnalytics(cmd.toLowerCase(), state.studyHistory ?? [], now))
  const add = cmd.match(/^add:\s*([\s\S]*)$/i)
  if (add) {
    const parts = add[1].split('|').map((part) => part.trim())
    const [topic, question, correct] = parts
    if (parts.length !== 3 || !field(topic, 60) || !field(question, 300) || !field(correct, 1000)) {
      return answer('Use study add: Topic | Question | Answer (up to 60, 300 and 1,000 characters).')
    }
    if (cards.some((c) => normalize(c.topic) === normalize(topic) && normalize(c.question) === normalize(question))) {
      return answer('That question is already in this topic.')
    }
    if (cards.length >= CARD_LIMIT) return answer('The local flashcard deck is full.')
    const card = { id: makeId(cards), topic, question, answer: correct, due: today, stage: 0 }
    state.cards = cards
    cards.push(card)
    return answer('Flashcard saved locally.\n' + head(card), true)
  }
  if (/^from\s+note(?:\s|$)/i.test(cmd)) {
    const source = /^from\s+note\s+([0-9a-f]{8}):\s*(.+)$/i.exec(cmd)
    if (!source || !field(source[2].trim(), 60)) return answer('Use study from note ID: Topic (up to 60 characters).')
    const topic = source[2].trim()
    const note = state.items?.find((entry) => entry.kind === 'note' && entry.id === source[1].toLowerCase())
    if (!note) return answer('No note with that ID. Use desk list note.')
    const rows = note.text.split(/\r?\n|\s+\|\|\s+/).map((row) => row.trim()).filter(Boolean)
    if (!rows.length || rows.length > 20) return answer('Use 1–20 Term :: Definition rows, separated by newlines or spaced ||.')
    const seen = new Set(cards.filter((c) => normalize(c.topic) === normalize(topic)).map((c) => normalize(c.question)))
    const pending = []
    let duplicates = 0
    for (const [index, row] of rows.entries()) {
      const separator = row.indexOf('::')
      const term = row.slice(0, Math.max(separator, 0)).trim()
      const correct = separator < 0 ? '' : row.slice(separator + 2).trim()
      const question = /[?？]$/.test(term) ? term : 'What does this mean? ' + term
      if (!term || !field(question, 300) || !field(correct, 1000)) {
        return answer('Check row ' + (index + 1) + ': use Term :: Definition or Question? :: Answer. No cards were saved.')
      }
      const key = normalize(question)
      if (seen.has(key)) duplicates++
      else {
        seen.add(key)
        pending.push({ topic, question, answer: correct, due: today, stage: 0 })
      }
    }
    if (cards.length + pending.length > CARD_LIMIT) return answer('There is not enough room in the local flashcard deck. No cards were saved.')
    if (pending.length) {
      const next = [...cards]
      for (const card of pending) next.push({ id: makeId(next), ...card })
      state.cards = next
    }
    return answer('Flashcards saved locally: ' + pending.length + ' · Duplicates skipped: ' + duplicates
      + '\nReview with: study next ' + topic, pending.length > 0)
  }
  const plan = cmd.match(/^plan\s+([0-9]{1,3})(?:\s+(.{1,60}))?$/i)
  if (plan) {
    const minutes = Number(plan[1])
    if (minutes < 10 || minutes > 180) return answer('Choose 10 to 180 study minutes.')
    const due = cards.filter((c) => c.due <= today && (!plan[2] || normalize(c.topic) === normalize(plan[2])))
    const review = due.length ? Math.min(Math.ceil(minutes / 2), due.length * 2) : 0
    const recap = Math.max(2, Math.round(minutes * 0.15))
    const lines = [
      `Study session · ${minutes} min${plan[2] ? ' · ' + plan[2] : ''}`,
      ...(review ? [`${review} min: Recall up to ${Math.min(due.length, Math.ceil(review / 2))} due cards (study next${plan[2] ? ' ' + plan[2] : ''}).`] : []),
      `${minutes - review - recap} min: Study your notes and write an example from memory.`,
      `${recap} min: Recap what you missed and add new flashcards.`,
    ]
    return answer(lines.join('\n'))
  }
  const read = cmd.match(/^(due|next|stats)(?:\s+(.{1,60}))?$/i)
  if (read) {
    const list = cards.filter((c) => !read[2] || normalize(c.topic) === normalize(read[2]))
    const due = list.filter((c) => c.due <= today).sort((a, b) => a.due.localeCompare(b.due))
    const op = read[1].toLowerCase()
    if (op === 'stats') {
      const upcoming = list.filter((c) => c.due > today).map((c) => c.due).sort()[0]
      return answer(`Flashcards: ${list.length} · Due: ${due.length} · Scheduled: ${list.length - due.length}`
        + (upcoming ? ` · Next review: ${upcoming}` : ''))
    }
    if (!due.length) return answer('No flashcards due for this selection.')
    if (op === 'next') return answer(head(due[0]) + `\nReply with: study check ${due[0].id}: YOUR ANSWER`)
    return answer(`${due.length} due\n` + due.slice(0, 12).map(head).join('\n'))
  }
  const check = cmd.match(/^check\s+([0-9a-f]{8}):\s*([\s\S]{1,1000})$/i)
  const reveal = cmd.match(/^reveal\s+([0-9a-f]{8})$/i)
  const grade = cmd.match(/^rate\s+([0-9a-f]{8})\s+(again|good)$/i)
  const match = check ?? reveal ?? grade
  if (!match) return answer('Unknown study command.\n' + studyHelp)
  const card = cards.find((c) => c.id === match[1].toLowerCase())
  if (!card) return answer('No flashcard with that ID.')
  const rating = `\nRate it: study rate ${card.id} again OR study rate ${card.id} good`
  if (check) {
    if (normalize(check[2]) === normalize(card.answer)) {
      return answer('Matches your saved answer.' + rating)
    }
    return answer('Not an exact match. A differently worded answer may still be right.\nSaved answer: ' + card.answer + rating)
  }
  if (reveal) return answer('Saved answer: ' + card.answer + rating)
  if (card.due > today) return answer('Already scheduled for ' + card.due + '.')
  if (grade[2].toLowerCase() === 'again') {
    if (card.stage === 0 && card.due === today) return answer('This card stays due today.')
    card.stage = 0
    card.due = today
  } else {
    card.due = future(now, intervals[Math.min(card.stage, intervals.length - 1)])
    card.stage = Math.min(card.stage + 1, intervals.length)
  }
  return answer('Next review: ' + card.due, true)
}


const quizPrompt = quiz => 'Question ' + (quiz.index + 1) + ' of ' + quiz.cards.length + ' · ' + quiz.cards[quiz.index].topic
  + '\n' + quiz.cards[quiz.index].question + '\nstudy answer: YOUR ANSWER · study quiz skip'

export function createStudyQuiz({random = randomInt, onComplete = () => {}} = {}) {
  let quiz
  const choose = (cmd, cards) => {
    const n = cmd.match(/^quiz\s+([0-9]{1,2})(?:\s+(.{1,60}))?$/i)
    if (!n || Number(n[1]) < 1 || Number(n[1]) > 15) return 'Use study quiz 1–15 [Topic].'
    if (quiz) return 'A quiz is already running. Finish it or use study quiz stop.'
    const pool = cards.filter(card => !n[2] || normalize(card.topic) === normalize(n[2]))
    if (!pool.length) return 'No saved flashcards match this quiz.'
    const picked = []
    while (picked.length < Number(n[1]) && pool.length) {
      const index = random(pool.length)
      picked.push(pool.splice(index, 1)[0])
    }
    quiz = {cards: picked,index: 0,exact: 0,skipped: 0,attempts: []}
    return quizPrompt(quiz)
  }
  return (cmd, cards) => {
    if (/^quiz stop$/i.test(cmd)) {
      if (!quiz) return 'No quiz is running.'
      quiz = undefined
      return 'Quiz stopped. Saved flashcards and review dates were not changed.'
    }
    const skip = /^quiz skip$/i.test(cmd)
    const attempt = /^answer:\s*([\s\S]{1,1000})$/i.exec(cmd)
    if (/^quiz(?:\s|$)/i.test(cmd) && !skip) return choose(cmd, cards)
    if (!skip && (!attempt || !attempt[1].trim())) return 'Use study answer: YOUR ANSWER.'
    if (!quiz) return 'No quiz is running. Start with study quiz 5 [Topic].'
    const card = quiz.cards[quiz.index]
    const correct = !skip && normalize(attempt[1]) === normalize(card.answer)
    if (skip) quiz.skipped++
    if (correct) quiz.exact++
    quiz.attempts.push({ topic: card.topic, outcome: correct ? 'exact' : skip ? 'skipped' : 'different' })
    quiz.index++
    const feedback = correct ? 'Matches your saved answer.' :
      (skip ? 'Skipped.' : 'Not an exact match; other wording can still be right.') + '\nSaved answer: ' + card.answer
    if (quiz.index < quiz.cards.length) return feedback + '\n\n' + quizPrompt(quiz)
    const score = 'Quiz finished: ' + quiz.exact + '/' + quiz.cards.length + ' exact matches; ' + quiz.skipped + ' skipped.'
    const attempts = quiz.attempts
    quiz = undefined
    onComplete(attempts)
    return feedback + '\n\n' + score
  }
}
