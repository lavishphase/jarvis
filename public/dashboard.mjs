import { setupStudio } from './studio.mjs'
import { tools, execute } from './toolkit.mjs'
const $ = (id) => document.getElementById(id)
const all = [...tools.values()]
const group = $('group'),
  input = $('input'),
  output = $('output'),
  list = $('list')
let current,
  result = ''
const fav = new Set()
try {
  for (const id of JSON.parse(localStorage.jarvisFavourites || '[]')) if (tools.has(id)) fav.add(id)
} catch {}
for (const g of ['Favourites', ...new Set(all.map((t) => t.group))]) group.add(new Option(g, g))
function reset() {
  result = ''
  output.textContent = 'Ready for input'
  $('status').textContent = ''
  $('download').disabled = $('copy').disabled = true
}
function render() {
  const term = $('search').value.trim().toLowerCase().replaceAll(' ', '-')
  const hits = all.filter(
    (t) =>
      (!group.value || (group.value === 'Favourites' ? fav.has(t.name) : group.value === t.group)) &&
      (t.name.includes(term) || t.hint.toLowerCase().includes(term) || t.group.toLowerCase().includes(term)),
  )
  $('count').textContent = hits.length + ' / ' + tools.size + ' TOOLS'
  list.replaceChildren(
    ...hits.map((t) => {
      const btn = document.createElement('button')
      btn.textContent = (fav.has(t.name) ? '★ ' : '') + t.name.replaceAll('-', ' ')
      btn.setAttribute('aria-current', String(current === t))
      btn.onclick = () => choose(t)
      return btn
    }),
  )
  $('pin').textContent = fav.has(current.name) ? '★ Favourite' : '☆ Favourite'
}
function choose(t) {
  current = t
  $('category').textContent = t.group.toUpperCase()
  $('title').textContent = t.name.replaceAll('-', ' ')
  $('hint').textContent = t.hint
  $('command').textContent = 'Chat command · tool ' + t.name + ' …'
  input.value = t.example
  reset()
  render()
}
$('search').oninput = group.onchange = () => {
  render()
  list.scrollTop = 0
}
$('search').onkeydown = (e) => {
  if (e.key === 'Enter') list.firstChild?.click()
}
$('pin').onclick = () => {
  if (fav.has(current.name)) fav.delete(current.name)
  else fav.add(current.name)
  try {
    localStorage.jarvisFavourites = JSON.stringify([...fav])
  } catch {
    $('status').textContent = 'Session only'
  }
  render()
}
input.oninput = reset
$('sample').onclick = () => {
  input.value = current.example
  reset()
}
$('run').onclick = () => {
  reset()
  try {
    result = execute(current.name, input.value)
    output.textContent = result
    $('download').disabled = $('copy').disabled = false
  } catch (e) {
    output.textContent = 'Check input · ' + e.message
  }
}
input.onkeydown = (e) => {
  if (e.ctrlKey && e.key === 'Enter') $('run').click()
}
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(result)
    $('status').textContent = 'Copied'
  } catch {
    $('status').textContent = 'Select the result to copy manually'
  }
}
$('download').onclick = () => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([result], { type: 'text/plain' }))
  a.download = current.name + '.txt'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
choose(tools.get('study-daily-target'))
setupStudio(() => current.name)
