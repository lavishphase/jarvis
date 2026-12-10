import { randomBytes } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { planMontage, renderMontage } from './montage.mjs'

const panel=(title, lines)=>({
  title, html:lines.map(s=>'<p class="hud-note">'+String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))+'</p>').join(''),
  anim:'materialise',accent:'cyan',
})
export function editIntent(request) {
  const text=request.trim().replace(/^(?:hey\s+)?jarvis[, ]+/i,'')
  if (/^edit jobs[.!]?$/i.test(text)) return {op:'list'}
  const follow=/^(status|export|cancel) edit ([a-f0-9]{8})[.!]?$/i.exec(text)
  if (follow) return {op:follow[1].toLowerCase(),id:follow[2].toLowerCase()}
  const match=/^(edit|render|preview)(?: project)? "([^"]+)" (?:into|as) a?\s*(\d{1,3})(?:-| )second (short|reel|landscape video|square video)(?: (dynamic|clean|cinematic))?[.!]?$/i.exec(text) ??
    /^(edit|render|preview)(?: project)? ([\p{L}\p{N}][\p{L}\p{N} ._-]{0,63}) (?:into|as) a?\s*(\d{1,3})(?:-| )second (short|reel|landscape video|square video)(?: (dynamic|clean|cinematic))?[.!]?$/iu.exec(text)
  const hindi=/^"([^"]+)" ka (\d{1,3})(?:-| )second (short|reel) (?:bana do|bna de)[.!]?$/i.exec(text)
  if (match || hindi) {
    const [,action,project,seconds,form,style]=match??['','edit',hindi[1],hindi[2],hindi[3]]
    if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,63}$/u.test(project) || Number(seconds)<6 || Number(seconds)>90) return {op:'help'}
    const orientation=form.toLowerCase().startsWith('landscape')?'landscape':form.toLowerCase().startsWith('square')?'square':'vertical'
    return {op:'start',project,seconds:Number(seconds),orientation,style:style?.toLowerCase()??'dynamic',final:action.toLowerCase()!=='preview'}
  }
  if (/^(edit|render|preview)(?: project)?\s[^\n]+(?:\b(?:short|reel)\b|\bproject\b)/i.test(text)) return {op:'help'}
  return null
}

export function createEditQueue({root=join(homedir(),'Videos'), plan=planMontage, render=renderMontage,
  id=()=>randomBytes(4).toString('hex')}={}) {
  const jobs=new Map()
  const listeners=new Set()
  let active
  function advance(job, phase) {
    const controller=new AbortController()
    active={job,controller}
    job.state=phase==='preview'?'Editing preview':'Rendering final'
    job.error=undefined
    void (async ()=>{
      try {
        if (!job.plan) job.plan=await plan({root,...job.spec},controller.signal)
        const result=await render(job.plan,{root,preview:phase==='preview',signal:controller.signal})
        controller.signal.throwIfAborted()
        job[phase]=result
        job.state=phase==='preview'?'Preview ready':'Final ready'
      } catch (error) {
        job.state=controller.signal.aborted?'Cancelled':'Failed'
        job.error=controller.signal.aborted?undefined:String(error.message).slice(0,240)
      } finally {
        if (active?.job===job) active=undefined
        const card=handle({op:'status',id:job.id}).panel
        for (const notify of listeners) { try { notify(card) } catch { /* local HUD disconnected */ } }
      }
    })()
  }
  const lookup=(key)=>jobs.get(key)
  const output=(key)=>lookup(key)?.final?.output??null
  function handle(intent) {
    if (intent.op==='help') return {answer:'Put clips in a folder under Videos, then try: Edit project "Lavrisez" into a 15-second Short. Say edit jobs to check progress.'}
    if (intent.op==='list') return {
      answer:jobs.size?'Edit jobs are listed on the HUD.':'No edit jobs yet.',
      panel:panel('EDIT JOBS',[...jobs.values()].reverse().slice(0,8).map(j=>j.id+' · '+j.spec.project+' · '+j.state)),
    }
    if (intent.op==='start') {
      if (active) return {answer:'Another edit is already running. Say edit jobs to check it.'}
      const key=id()
      if (jobs.has(key)) throw new Error('Could not allocate a unique edit ID. Try again.')
      const job={id:key,spec:intent}
      if (jobs.size>=16) jobs.delete(jobs.keys().next().value)
      jobs.set(key,job)
      advance(job,intent.final?'final':'preview')
      return {answer:'Edit started. It can render in the background while JARVIS and the computer stay on.',
        panel:panel('EDIT STARTED',[job.spec.project,'Status edit '+key,'Cancel edit '+key])}
    }
    const job=lookup(intent.id)
    if (!job) return {answer:'That edit ID is not in this JARVIS session. Say edit jobs.'}
    if (intent.op==='cancel') {
      if (active?.job!==job) return {answer:'That edit is not running.'}
      active.controller.abort()
      return {answer:'Stopping the render. Source files are unchanged.'}
    }
    if (intent.op==='export') {
      if (active) return {answer:'Another edit is already running. Try again after it finishes.'}
      if (job.final) return {answer:'The final MP4 already exists.',panel:panel('FINAL READY',[job.final.output])}
      if (!job.preview || !job.plan) return {answer:'A successful preview is required before exporting this edit.'}
      advance(job,'final')
      return {answer:'Rendering the final full-resolution MP4.',panel:panel('EXPORT STARTED',['Status edit '+job.id])}
    }
    const media=job.final??job.preview
    const lines=[job.id+' · '+job.state,job.spec.project]
    if (job.error) lines.push(job.error)
    if (media) {
      lines.push(media.output, Math.round(media.duration*10)/10+' s · '+media.width+' × '+media.height, media.report)
      if (!job.final) lines.push('Export edit '+job.id)
      if (job.final) lines.push('Upload edit '+job.id+' to YouTube as "Your title"')
    }
    return {answer:'Edit status: '+job.state+'.',panel:panel('EDIT STATUS',lines)}
  }
  const subscribe=(listener)=>{ listeners.add(listener); return ()=>listeners.delete(listener) }
  return {handle,output,subscribe}
}
