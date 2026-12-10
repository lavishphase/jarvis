import { randomInt } from 'node:crypto'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { inspectUploadFile } from './youtube-private.mjs'
import { validCaption } from './instagram-reels.mjs'

const hour=60*60_000
const day=24*hour
const fileName=(s)=>/^[-\p{L}\p{N}][^\\/:*?"<>|\p{Cc}]{0,169}\.mp4$/iu.test(s)
const esc=(s)=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const card=(title,lines)=>({title,html:lines.map(s=>'<p class="hud-note">'+esc(s)+'</p>').join(''),anim:'materialise',accent:'cyan'})
const range=(slot)=>String(slot).padStart(2,'0')+':00–'+String((slot+3)%24).padStart(2,'0')+':00'
const median=(ns)=>{const sorted=[...ns].sort((a,b)=>a-b);const i=Math.floor(sorted.length/2);return sorted.length%2?sorted[i]:(sorted[i-1]+sorted[i])/2}
function dailyFormat(zone){
  return new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
}
function parts(format,ms){return Object.fromEntries(format.formatToParts(ms).map(x=>[x.type,x.value]))}

export function recommendReelWindow(posts,{zone,now=Date.now()}={}){
  const format=dailyFormat(zone)
  const slots=new Map()
  let matched=0
  for(const row of posts){
    if(row?.media_product_type!=='REELS'||typeof row.timestamp!=='string')continue
    const at=Date.parse(row.timestamp)
    if(!Number.isFinite(at)||now-at<2*day||now-at>60*day||
      !Number.isSafeInteger(row.like_count)||row.like_count<0||
      !Number.isSafeInteger(row.comments_count)||row.comments_count<0)continue
    const date=parts(format,at)
    const slot=Math.floor(Number(date.hour)/3)*3
    const data=slots.get(slot)??{counts:[],dates:new Set()}
    data.counts.push(row.like_count+row.comments_count)
    data.dates.add(date.year+'-'+date.month+'-'+date.day)
    slots.set(slot,data);matched++
  }
  const choices=[...slots].filter(([,x])=>x.dates.size>=3)
    .map(([slot,x])=>({slot,count:x.counts.length,dates:x.dates.size,score:median(x.counts)}))
    .sort((a,b)=>b.score-a.score||b.dates-a.dates||a.slot-b.slot)
  // With only one sampled slot, there is nothing to compare.
  return {matched,choice:choices.length>=2&&choices[0].score>0?choices[0]:null}
}
function nextSlot(slot,zone,now){
  const format=dailyFormat(zone)
  const from=Math.ceil((now+2*60_000)/60_000)*60_000
  for(let i=0;i<24*60;i++){
    const at=from+i*60_000
    const p=parts(format,at)
    if(Number(p.hour)===slot&&Number(p.minute)===0)return at
  }
  return null
}
function scheduledTime(input) {
  const m=/^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(Z|[+-]\d\d:\d\d)$/i.exec(input)
  if(!m)return NaN
  const localStamp=m[1]+'-'+m[2]+'-'+m[3]+'T'+m[4]+':'+m[5]
  const calendar=Date.parse(localStamp+'Z')
  if(!Number.isFinite(calendar)||new Date(calendar).toISOString().slice(0,16)!==localStamp)return NaN
  return Date.parse(input)
}
function timeText(at,zone){
  return new Intl.DateTimeFormat('en-IN',{timeZone:zone,dateStyle:'medium',timeStyle:'short'}).format(at)+' ('+zone+')'
}

export function instagramIntent(input){
  const t=input.trim().replace(/^(?:hey\s+)?jarvis[, ]+/i,'')
  if(/^instagram (?:posting time|best time|timing)[.!]?$/i.test(t)||/^(?:insta|instagram) (?:pe|par) post karne ka (?:sahi|best) time batao[.!]?$/i.test(t))return {op:'timing'}
  if(/^instagram status[.!]?$/i.test(t))return {op:'status'}
  if(/^instagram reel status[.!]?$/i.test(t))return {op:'graphic-status'}
  if(/^instagram cancel[.!]?$/i.test(t))return {op:'cancel'}
  const ok=/^instagram confirm (\d{6})[.!]?$/i.exec(t)
  if(ok)return {op:'confirm',code:ok[1]}
  const plan=/^instagram plan for ([\s\S]{4,2000})$/i.exec(t)
  if(plan)return {op:'plan',brief:plan[1].trim()}
  const combined=/^(?:create|make|generate) instagram reel (?:about|for) "([^"\n]{4,1500})" and prepare upload(?: at ("[^"]+"|suggested time))?[.!]?$/i.exec(t)
  if(combined)return {op:'generate',brief:combined[1].trim(),prepare:true,time:combined[2]?.replace(/^"|"$/g,'')}
  const generate=/^(?:create|make|generate) instagram reel (?:about|for) "([^"\n]{4,1500})"[.!]?$/i.exec(t)
    ?? /^"([^"\n]{4,1500})" (?:pe|par|ke liye) (?:insta|instagram) reel (?:bana do|bna de)[.!]?$/i.exec(t)
  if(generate)return {op:'generate',brief:generate[1].trim()}
  const draft=/^(?:prepare|upload) instagram (?:reel "([^"\n]+)"|edit ([a-f0-9]{8})|generated reel) (about|with caption) "([^"\n]+)"(?: at ("[^"]+"|suggested time))?(?: (with ai disclosure))?[.!]?$/i.exec(t)
    ?? /^"([^"\n]+)" instagram (?:pe|par) reel upload (?:kar do|karo) (about|with caption) "([^"\n]+)"[.!]?$/i.exec(t)
  if(draft){
    const english=/^(?:prepare|upload)/i.test(t)
    const [,name,editId,mode,detail,time,disclosure]=english?draft:[draft[0],draft[1],undefined,draft[2],draft[3]]
    if(name&&!fileName(name)||!validCaption(detail)||mode.toLowerCase()==='about'&&detail.length>1500)return {op:'help'}
    return {op:'prepare',name,editId:editId?.toLowerCase(),generated:!name&&!editId,mode:mode.toLowerCase(),detail,
      time:time?.replace(/^"|"$/g,''),ai:Boolean(disclosure)||(!name&&!editId)}
  }
  if(/^instagram (?:posting|best|plan|confirm|cancel|reel|status)\b|^(?:prepare|upload) instagram\b|^(?:create|make|generate) instagram\b/i.test(t))return {op:'help'}
  return null
}

export function createInstagramWorkflow({api,reply,editOutput,renderGraphic,videoRoot=join(homedir(),'Videos'),
  draftRoot=join(homedir(),'JARVIS'),zone=Intl.DateTimeFormat().resolvedOptions().timeZone,
  inspect=inspectUploadFile,now=Date.now,makeCode=()=>String(randomInt(100000,1000000)),timer=setTimeout,clear=clearTimeout}={}){
  let pending
  let preparing=false
  let job
  let graphic
  let generation
  const listeners=new Set()
  const subscribe=(fn)=>{listeners.add(fn);return()=>listeners.delete(fn)}
  function notify(panel){for(const fn of listeners){try{fn(panel)}catch{/* detached HUD */}}}
  const active=()=>job&&['Waiting to publish','Publishing'].includes(job.state)
  function jobCard(j){return card('INSTAGRAM STATUS',[
    j.state,'@'+j.account.name,j.clip.rel,timeText(j.at,zone),...(j.note?[j.note]:[]),...(j.result?.permalink?[j.result.permalink]:[]),
  ])}
  function graphicCard(){return card('GENERATED REEL',[
    graphic.state,...(graphic.output?[graphic.output,'Review it before preparing an Instagram post.']:[]),...(graphic.note?[graphic.note]:[]),
  ])}
  function queue(approved){
    const task={...approved,state:'Waiting to publish',controller:new AbortController()}
    job=task
    const start=async()=>{
      if(task.state!=='Waiting to publish')return
      const delta=task.at-now()
      if(delta>0){task.timer=timer(()=>void start(),delta);return}
      if(delta< -120_000){task.state='Missed window';task.note='The computer or app was not available at the approved time. Nothing was posted.';notify(jobCard(task));return}
      task.state='Publishing'
      notify(jobCard(task))
      try{
        task.result=await api.publish({account:task.account,clip:task.clip,caption:task.caption,root:videoRoot,ai:task.ai},task.controller.signal)
        task.state='Published'
        task.note='Meta returned Reel ID '+task.result.id+'.'
      }catch(error){
        task.state=task.controller.signal.aborted?'Cancelled; verify your profile':'Not verified'
        task.note=task.controller.signal.aborted?'Check whether Instagram already published before starting another upload.':String(error.message).slice(0,240)
      }
      notify(jobCard(task))
    }
    task.timer=timer(()=>void start(),Math.max(0,task.at-now()))
    return task
  }
  async function signalFrom(account,signal){
    const recent=await api.recent(account.id,signal)
    return recommendReelWindow(recent,{now:now(),zone})
  }
  function evidence(result){
    return result.choice
      ? 'Window to test: '+range(result.choice.slot)+' '+zone+' · '+result.choice.count+' Reels across '+result.choice.dates+' days · median '+result.choice.score+' likes + comments.'
      : 'No reliable comparison: '+result.matched+' eligible Reels. Need at least three different dates in two posting windows.'
  }
  const handle=async(intent,signal)=>{
    if(intent.op==='help')return {answer:'Try Instagram posting time, Instagram plan for your topic, or Prepare Instagram reel "clip.mp4" about "your topic". Nothing posts without the review code.'}
    if(intent.op==='graphic-status')return graphic ? {answer:'Generated Reel: '+graphic.state+'.',panel:graphicCard()} : {answer:'No generated Instagram Reel in this session.'}
    if(intent.op==='status'){
      if(job)return {answer:'Instagram: '+job.state+'.',panel:jobCard(job)}
      if(graphic)return {answer:'Generated Reel: '+graphic.state+'.',panel:graphicCard()}
      return {answer:pending?'A Reel is awaiting your exact approval code.':'No Instagram work in this session.'}
    }
    if(intent.op==='cancel'){
      pending=undefined
      if(preparing) generation=undefined
      if(graphic?.state==='Rendering')graphic.controller.abort()
      if(job?.state==='Waiting to publish'){
        clear(job.timer);job.state='Cancelled'
        return {answer:'Scheduled Reel cancelled before upload.'}
      }
      if(job?.state==='Publishing'){
        job.controller.abort()
        return {answer:'I requested a stop. Check your Instagram profile in case publishing already took effect.'}
      }
      return {answer:'Any pending Instagram approval was cleared.'}
    }
    if(intent.op==='confirm'){
      if(active())return {answer:'An Instagram job is already active.'}
      if(!pending||pending.expires<now()||pending.code!==intent.code)return {answer:'No matching Instagram approval. Prepare and review the Reel again.'}
      const approved=pending;pending=undefined
      if(approved.scheduled&&approved.at<=now())return {answer:'That time passed before approval. Prepare the Reel with a new time.'}
      if(!approved.scheduled)approved.at=now()
      const created=queue(approved)
      return {answer:approved.scheduled?'Approved and scheduled while this computer stays awake.':'Approved. Instagram will process and publish the Reel.',panel:jobCard(created)}
    }
    if(intent.op==='plan'){
      const task='Draft a Markdown Instagram Reel plan: original hook, 15–25 second shot list, one caption with up to five relevant hashtags, and two test ideas using retention and saves. Use only claims supported by the brief, no fake engagement, no viral guarantee, and match its language.\nBrief: '+intent.brief
      const {answer}=await reply([{role:'user',content:task}],signal)
      signal.throwIfAborted()
      await mkdir(draftRoot,{recursive:true})
      const dir=await mkdtemp(join(draftRoot,'instagram-plan-'))
      const path=join(dir,'reel-plan.md')
      await writeFile(path,answer.trim()+'\n',{flag:'wx'})
      return {answer:'Instagram Reel plan saved locally. Nothing was published.',panel:card('REEL PLAN',[path,'Hook · shot list · caption · growth experiments'])}
    }
    if(intent.op==='generate'){
      if(!renderGraphic)return {answer:'The text animation renderer is not configured on this computer.'}
      if(graphic?.state==='Rendering')return {answer:'One Instagram Reel is already rendering.'}
      const g={state:'Rendering',controller:new AbortController()}
      graphic=g
      void(async()=>{
        try{
          const task='Write four original short scenes for a 9:16 motion typography Reel. Return JSON only, an array of four strings. Each scene is at most 65 characters. First scene is an honest hook; last is a clear CTA. Keep facts from the brief. No fake claims; match the brief language.\nBrief: '+intent.brief
          const {answer}=await reply([{role:'user',content:task}],g.controller.signal)
          const raw=answer.trim().replace(/^```(?:json)?\s*|\s*```$/gi,'')
          const scenes=JSON.parse(raw)
          if(!Array.isArray(scenes)||scenes.length!==4||scenes.some(x=>typeof x!=='string'||!x.trim()||[...x].length>65)){
            throw new Error('The script did not match the four-scene format. Try a shorter brief.')
          }
          await mkdir(videoRoot,{recursive:true})
          const result=await renderGraphic({scenes,root:videoRoot,signal:g.controller.signal})
          g.controller.signal.throwIfAborted()
          g.output=result.output;g.state='Ready'
          if(intent.prepare){
            try{
              const prepared=await handle({op:'prepare',generated:true,mode:'about',detail:intent.brief,time:intent.time,ai:true},g.controller.signal)
              g.reviewPanel=prepared.panel
              g.note=prepared.answer
            }catch(error){g.note='MP4 ready. Upload review not prepared: '+String(error.message).slice(0,155)}
          }
        }catch(error){g.state=g.controller.signal.aborted?'Cancelled':'Failed';g.note=String(error.message).slice(0,200)}
        if(graphic===g){notify(graphicCard());if(g.reviewPanel)notify(g.reviewPanel)}
      })()
      return {answer:'Generating a local animated text Reel. I will show its output when ready.',panel:graphicCard()}
    }
    const account=await api.account(signal)
    if(intent.op==='timing'){
      const result=await signalFrom(account,signal)
      return {answer:result.choice?'I found a historical posting window worth testing.':'There is not enough comparable Reel history to recommend a time.',
        panel:card('INSTAGRAM POSTING WINDOW',['@'+account.name,evidence(result),'Recent Reels only; this is not a prediction or guarantee of reach.'])}
    }
    if(intent.op==='prepare'){
      if(active()||preparing)return {answer:'Another Instagram workflow is active.'}
      preparing=true
      const seq={};generation=seq;pending=undefined
      try{
        const input=intent.generated?graphic?.output:intent.editId?editOutput?.(intent.editId):join(videoRoot,intent.name)
        if(!input)throw new Error('Generate or export a finished MP4 first.')
        const clip=await inspect(input,videoRoot)
        let result
        try {result=await signalFrom(account,signal)}catch(error){if(signal.aborted)throw error}
        let at=now()
        if(intent.time&&intent.time.toLowerCase()!=='now'){
          if(/^suggested time$/i.test(intent.time)){
            at=result?.choice?nextSlot(result.choice.slot,zone,now()):null
            if(!at)throw new Error('No comparable posting window is available. Give an exact local time with its UTC offset.')
          }else{
            at=scheduledTime(intent.time)
            if(!Number.isFinite(at))throw new Error('Use a valid exact time with offset, e.g. 2026-12-11T19:00+05:30.')
          }
          if(at<now()+60_000||at>now()+day)throw new Error('Schedule from one minute up to 24 hours ahead.')
        }
        const caption=intent.mode==='with caption'?intent.detail:(await reply([{role:'user',content:
          'Draft only one standalone Instagram Reel caption from this brief. Open with a clear hook and use a relevant CTA, at most five relevant hashtags, no unsupported claims or viral promises. Keep the brief’s language, plain text, under 700 characters.\nBrief: '+intent.detail,
        }],signal)).answer.trim()
        if(!validCaption(caption))throw new Error('The caption did not fit Instagram’s 1–2,200-character limit.')
        signal.throwIfAborted()
        if(generation!==seq)return {answer:'That Instagram review was cancelled.'}
        const code=makeCode()
        const scheduled=Boolean(intent.time&&intent.time.toLowerCase()!=='now')
        pending={account,clip,caption,at,scheduled,ai:Boolean(intent.ai),code,expires:now()+5*60_000}
        return {answer:'Review the exact video, account, caption and time on the HUD. Nothing has been uploaded.',
          panel:card('REVIEW INSTAGRAM REEL',['@'+account.name,clip.rel,caption,
            'Publish: '+(scheduled?timeText(at,zone):'after approval and Meta processing'),
            pending.ai?'AI disclosure flag: on.':'AI disclosure flag: off.',
            result?evidence(result):'Account timing history was unavailable.',
            'Instagram confirm '+code+' · expires in 5 minutes'])}
      }finally{preparing=false}
    }
    return {answer:'No Instagram workflow matched.'}
  }
  return {handle,subscribe}
}
