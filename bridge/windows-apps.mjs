import { runWindowsDesktop } from './windows-desktop.mjs'

const aliases = new Map([
  ['chrome','google chrome'], ['edge','microsoft edge'], ['vscode','visual studio code'],
  ['vs code','visual studio code'], ['ms word','word'], ['ms excel','excel'],
])
const plain = /^[\p{L}\p{N}][\p{L}\p{N} ._()&'+-]{0,99}$/u
function key(value) {
  return value.trim().toLowerCase().replace(/\s+/g,' ')
}
const safe = (value) => String(value).replace(/[&<>"']/g,(c)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const panel = (title,rows)=>({title,html:'<div class="hud-rows">'+rows.map((name,i)=>
  '<div class="hud-row"><span class="hud-idx">'+(i+1)+'</span><span class="hud-label">'+safe(name)+'</span></div>').join('')+'</div>',
anim:'materialise',accent:'cyan'})

export function appIntent(input) {
  const text=input.trim().replace(/^(?:hey\s+)?jarvis[, ]+/i,'').replace(/[.!?]$/,'')
  if (/^(?:list|show)(?: installed| my)? apps$/i.test(text) || /^apps ki list(?: dikhao)?$/i.test(text)) return {op:'find',name:''}
  const number=/^(?:open|launch) app ([1-9]|1[0-5])$/i.exec(text)
  if (number) return {op:'pick',number:Number(number[1])}
  const find=/^(?:find|search(?: for)?) apps? (.+)$/i.exec(text)
  const open=/^(?:open|launch) (?:app )?(.+)$/i.exec(text) ??
    /^(.+) (?:kholo|khol do|open karo)$/i.exec(text)
  const match=find??open
  if (!match) return null
  const name=match[1].trim().replace(/^"([^"]+)"$/,'$1')
  if (!plain.test(name)) return null
  return {op:find?'find':'open',name}
}

export function createWindowsApps({enabled=false,platform=process.platform,run=runWindowsDesktop,now=Date.now}={}) {
  let options=[]
  let expires=0
  let busy=false
  async function launch(candidate, signal) {
    const result=await run({op:'apps-launch',id:candidate.id,name:candidate.name},signal)
    signal.throwIfAborted()
    if (result?.ok) return {answer:'I asked Windows to open '+candidate.name+'.'}
    if (result?.code==='stale') return {answer:'That app entry changed. Search for it again.'}
    return {answer:'Windows did not confirm that it could launch that app.'}
  }
  return async (intent,signal)=>{
    if (platform!=='win32') return {answer:'Installed-app discovery runs on native Windows.'}
    if (!enabled) return {answer:'Open Start-JARVIS-Desktop.cmd to use installed-app commands.'}
    if (busy) return {answer:'One app command is already running. Try again shortly.'}
    busy=true
    try {
      if (intent.op==='pick') {
        const candidate=now()<=expires?options[intent.number-1]:null
        if (!candidate) return {answer:'Search for an app first, then say open app and its number.'}
        options=[]; expires=0
        return await launch(candidate,signal)
      }
      options=[]; expires=0
      const name=key(intent.name)
      const query=aliases.get(name)??name
      const result=await run({op:'apps-search',query},signal)
      signal.throwIfAborted()
      if (!result?.ok) return {answer:'I could not read your Windows Start menu.'}
      const apps=Array.isArray(result.apps)?result.apps.filter(x=>typeof x?.name==='string'&&x.name.trim()&&
        x.name.length<=180&&typeof x.id==='string'&&x.id.length>0&&x.id.length<=255).slice(0,15):[]
      if (!apps.length) return {answer:'No matching installed app showed up in your Start menu.'}
      const exact=apps.filter(app=>key(app.name)===query)
      if (intent.op==='open'&&exact.length===1) return await launch(exact[0],signal)
      // Never guess a similarly named program or launch from a search alone.
      options=apps
      expires=now()+120_000
      return {answer:'Matches are on the HUD. Say open app followed by its number.',
        panel:panel('INSTALLED APPS',apps.map(x=>x.name))}
    } catch (error) {
      if (signal.aborted) throw error
      return {answer:'Windows app search or launch did not finish.'}
    } finally { busy=false }
  }
}
