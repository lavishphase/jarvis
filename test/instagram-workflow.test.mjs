import assert from 'node:assert/strict'
import { mkdtemp,rm,writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createInstagramReels } from '../bridge/instagram-reels.mjs'
import { createInstagramWorkflow,instagramIntent,recommendReelWindow } from '../bridge/instagram-workflow.mjs'
import { inspectUploadFile } from '../bridge/youtube-private.mjs'
const signal=()=>new AbortController().signal
const ig={id:'17841401234567890',name:'lavrisez',page:'1234567'}
const at=Date.parse('2026-12-10T12:00:00Z')
const history=[
  ...[1,2,3].map((d,i)=>({timestamp:'2026-12-0'+d+'T14:00:00Z',like_count:45+i,comments_count:3,media_product_type:'REELS'})),
  ...[4,5,6].map((d,i)=>({timestamp:'2026-12-0'+d+'T04:00:00Z',like_count:11+i,comments_count:2,media_product_type:'REELS'})),
]

test('time recommendation uses local windows, robust medians, and minimum distinct dates',()=>{
  const {choice,matched}=recommendReelWindow([...history,
    {timestamp:'2026-12-09T14:00:00Z',like_count:10000,comments_count:0,media_product_type:'REELS'},
    {timestamp:'2026-12-01T17:00:00Z',like_count:20000,comments_count:0,media_product_type:'REELS'},
  ],{zone:'Asia/Kolkata',now:at})
  assert.equal(matched,7)
  assert.deepEqual(choice,{slot:18,count:3,dates:3,score:49})
  assert.equal(recommendReelWindow(history.slice(0,3),{zone:'Asia/Kolkata',now:at}).choice,null)
})

test('command parsing is explicit about review, timing and disclosure',()=>{
  assert.deepEqual(instagramIntent('Create Instagram Reel about "Lavrisez launch" and prepare upload at suggested time'),
    {op:'generate',brief:'Lavrisez launch',prepare:true,time:'suggested time'})
  const r=instagramIntent('Prepare Instagram generated reel with caption "Next drop"')
  assert.equal(r.ai,true);assert.equal(r.generated,true);assert.equal(r.detail,'Next drop')
  assert.equal(instagramIntent('Upload Instagram reel "../secret.mp4" about "drop"').op,'help')
  assert.equal(instagramIntent('Instagram kholo'),null)
})

test('Meta client sends bytes only after account and file verification, then publishes the finished container',async()=>{
  const root=await mkdtemp(join(tmpdir(),'jarvis-ig-api-'))
  try{
    const path=join(root,'reel.mp4')
    await writeFile(path,'local video bytes')
    const clip=await inspectUploadFile(path,root)
    const calls=[]
    let reads=0
    const token='mockMetaPageToken01234'
    const api=createInstagramReels({token,wait:async(ms)=>assert.equal(ms,60000),request:async(input,opt)=>{
      const u=new URL(input);calls.push(u.pathname);assert.equal(opt.redirect,'error')
      if(u.pathname.endsWith('/me'))return Response.json({id:ig.page,instagram_business_account:{id:ig.id,username:ig.name}})
      if(u.pathname.endsWith('/media')){
        const body=JSON.parse(opt.body)
        assert.deepEqual(body,{media_type:'REELS',upload_type:'resumable',caption:'A new drop',is_ai_generated:true})
        return Response.json({id:'12345678',uri:'https://untrusted.example/ignore'})
      }
      if(u.hostname==='rupload.facebook.com'){
        assert.equal(opt.headers.Authorization,'OAuth '+token)
        assert.equal(opt.headers.file_size,String(clip.size))
        const parts=[]
        for await(const c of opt.body)parts.push(c)
        assert.equal(Buffer.concat(parts).toString(),'local video bytes')
        return Response.json({success:true})
      }
      if(u.pathname.endsWith('/12345678'))return Response.json({status_code:++reads===1?'IN_PROGRESS':'FINISHED'})
      if(u.pathname.endsWith('/media_publish')){
        assert.equal(reads,2)
        assert.deepEqual(JSON.parse(opt.body),{creation_id:'12345678'})
        return Response.json({id:'87654321'})
      }
      assert.equal(u.pathname,'/v27.0/87654321')
      return Response.json({id:'87654321',permalink:'https://www.instagram.com/reel/demolink/'})
    }})
    const out=await api.publish({account:ig,clip,caption:'A new drop',root,ai:true},signal())
    assert.deepEqual(out,{id:'87654321',permalink:'https://www.instagram.com/reel/demolink/'})
    assert.equal(calls.length,7)
    await writeFile(path,'changed size')
    await assert.rejects(api.publish({account:ig,clip,caption:'A new drop',root},signal()),/video changed/)
    assert.equal(calls.length,8) // only account re-check, no second transfer
  }finally{await rm(root,{recursive:true,force:true})}
})

test('review never publishes; confirmed schedule runs once and misses stale windows',async()=>{
  let n=at
  let samples=0
  const tasks=[]
  const publications=[]
  const api={account:async()=>ig,recent:async()=>{samples++;return history},
    publish:async(payload)=>{publications.push(payload);return {id:'87654321'}}}
  const igWork=createInstagramWorkflow({api,zone:'Asia/Kolkata',now:()=>n,makeCode:()=> '432123',
    timer:(fn,ms)=>{tasks.push({fn,ms});return tasks.length},
    inspect:async()=>({file:'example.mp4',rel:'example.mp4',size:512}),reply:async()=>({answer:'A new drop.'})})
  const intent=instagramIntent('Prepare Instagram reel "example.mp4" about "launch" at suggested time')
  const draft=await igWork.handle(intent,signal())
  assert.match(draft.panel.html,/@lavrisez/)
  assert.match(draft.panel.html,/A new drop/)
  assert.match(draft.panel.html,/432123/)
  assert.equal(publications.length,0)
  assert.equal(tasks.length,0)
  await igWork.handle({op:'confirm',code:'000000'},signal())
  assert.equal(tasks.length,0)
  await igWork.handle({op:'confirm',code:'432123'},signal())
  assert.equal(tasks.length,1)
  n+=tasks[0].ms
  tasks[0].fn()
  await new Promise(setImmediate)
  assert.equal(publications.length,1)
  assert.equal(publications[0].caption,'A new drop.')
  await igWork.handle({op:'confirm',code:'432123'},signal())
  assert.equal(tasks.length,1)
  await igWork.handle(intent,signal())
  await igWork.handle({op:'confirm',code:'432123'},signal())
  n+=tasks[1].ms+120001
  tasks[1].fn()
  await new Promise(setImmediate)
  assert.equal(publications.length,1)
  assert.match((await igWork.handle({op:'status'},signal())).answer,/Missed window/)
  assert.equal(samples,2)
})

test('a generated Reel prepares review and disclosure without implied publishing authority',async()=>{
  const root=await mkdtemp(join(tmpdir(),'jarvis-ig-generate-'))
  try{
    const notices=[]
    let requested=0
    const work=createInstagramWorkflow({videoRoot:root,zone:'UTC',now:()=>at,makeCode:()=> '470347',
      renderGraphic:async({scenes})=>{assert.equal(scenes.length,4);return {output:join(root,'reel.mp4')}},
      inspect:async()=>({file:join(root,'reel.mp4'),rel:'reel.mp4',size:12}),
      api:{account:async()=>ig,recent:async()=>[],publish:()=>assert.fail('No publication without explicit confirmation')},
      reply:async()=>({answer:++requested===1?'["First","Second","Third","Final"]':'New launch.'}),
    })
    work.subscribe(panel=>notices.push(panel))
    const result=await work.handle(instagramIntent('Create Instagram Reel about "Lavrisez" and prepare upload'),signal())
    assert.match(result.answer,/animated text Reel/)
    for(let i=0;i<50&&!notices.some(p=>p.title==='REVIEW INSTAGRAM REEL');i++)await new Promise(r=>setTimeout(r,10))
    const review=notices.find(p=>p.title==='REVIEW INSTAGRAM REEL')
    assert.ok(review)
    assert.match(review.html,/AI disclosure flag: on/)
    assert.match(review.html,/Instagram confirm 470347/)
  }finally{await rm(root,{recursive:true,force:true})}
})
