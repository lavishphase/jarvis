import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { creatorIntent, createCreatorWorkflows } from '../bridge/creator-workflows.mjs'
import { createYouTubePrivate, inspectUploadFile } from '../bridge/youtube-private.mjs'

const channel = { id:'UCabcdefghijklmnopqrstuv', name:'Creator <channel>' }
const signal = () => new AbortController().signal
const stage = creatorIntent('Jarvis, trim "clip.mp4" from 2 to 12 and upload it to YouTube as "Launch"')
test('recognizes the exact request and the trim range without handing it to a model', () => {
  assert.deepEqual(stage, { op:'prepare', name:'clip.mp4', title:'Launch', trim:{op:'trim', name:'clip.mp4',start:2,duration:10} })
  assert.deepEqual(creatorIntent('upload "../clip.mp4" to YouTube as "Hi"'), {op:'upload-help'})
  assert.deepEqual(creatorIntent('upload "clip.mp4" to YouTube as "<html>"'), {op:'upload-help'})
  assert.equal(creatorIntent('yes'), null)
})

test('edits and previews before upload; one approval works only once', async () => {
  const events = []
  const flow = createCreatorWorkflows({
    enabled:true, videoRoot:'/videos', makeCode:()=> '123456',
    youtube:{ channel:async()=>channel, upload:async(data)=>{
      events.push(data); return {url:'https://studio.youtube.com/video/abcdefghijk/edit'}
    } },
    trim:async()=>({ok:true,path:'/videos/edit/trimmed.mp4'}),
    inspect:async(path)=>({file:path,rel:'edit/trimmed.mp4',size:3,mtime:1}),
  })
  const preview = await flow(stage, signal())
  assert.equal(events.length,0)
  assert.match(preview.panel.html,/123456/)
  assert.match(preview.panel.html,/&lt;channel&gt;/)
  assert.equal(preview.answer.includes('123456'),false)
  assert.match((await flow({op:'confirm',code:'000000'},signal())).answer,/no matching/i)
  assert.equal(events.length,0)
  assert.match((await flow({op:'confirm',code:'123456'},signal())).answer,/Private upload confirmed/)
  assert.equal(events[0].clip.rel,'edit/trimmed.mp4')
  assert.equal(events[0].channelId,channel.id)
  await flow({op:'confirm',code:'123456'},signal())
  assert.equal(events.length,1)
})

test('cancelled and expired upload drafts never transfer the video', async () => {
  let now = 100
  const flow = createCreatorWorkflows({enabled:true, now:()=>now, makeCode:()=> '123456',
    youtube:{channel:async()=>channel,upload:()=>assert.fail('Unexpected transfer')},
    trim:async()=>({ok:true,path:'trimmed.mp4'}), inspect:async()=>({rel:'trimmed.mp4'})})
  await flow(stage,signal())
  now += 5*60_000+1
  assert.match((await flow({op:'confirm',code:'123456'},signal())).answer,/no matching/i)
  await flow(stage,signal())
  await flow({op:'cancel'},signal())
  assert.match((await flow({op:'confirm',code:'123456'},signal())).answer,/no matching/i)
})

test('YouTube API confirms account and visibility; mock consumes the actual file bytes', async () => {
  const root = await mkdtemp(join(tmpdir(),'jarvis-upload-test-'))
  try {
    const path = join(root,'clip.mp4')
    await writeFile(path,'clip bytes')
    const clip = await inspectUploadFile(path,root)
    const calls = []
    const request = async (url, req) => {
      assert.equal(req.redirect,'error')
      assert.equal(req.headers.Authorization,'Bearer fakeOAuthToken123')
      calls.push(req.method??'GET')
      if (calls.length === 1) return Response.json({items:[{id:channel.id,snippet:{title:channel.name}}]})
      if (calls.length === 2) {
        assert.equal(JSON.parse(req.body).status.privacyStatus,'private')
        return new Response(null,{headers:{Location:'https://www.googleapis.com/upload/youtube/v3/videos?upload_id=one'}})
      }
      assert.equal(req.method,'PUT')
      const buffers = []
      for await (const chunk of req.body) buffers.push(chunk)
      assert.equal(Buffer.concat(buffers).toString(),'clip bytes')
      return Response.json({id:'abcdefghijk',status:{privacyStatus:'private'},snippet:{channelId:channel.id}})
    }
    const api = createYouTubePrivate({token:'fakeOAuthToken123',request})
    const result = await api.upload({clip,title:'Launch',channelId:channel.id,root},signal())
    assert.match(result.url,/studio.youtube.com/)
    assert.deepEqual(calls,['GET','POST','PUT'])
  } finally { await rm(root,{recursive:true,force:true}) }
})

test('rejects a changed file or non-Google upload destination before PUT', async () => {
  const root = await mkdtemp(join(tmpdir(),'jarvis-upload-test-'))
  try {
    const path = join(root,'clip.mp4')
    await writeFile(path,'one')
    const clip = await inspectUploadFile(path,root)
    await writeFile(path,'changed size')
    let calls = 0
    const api = createYouTubePrivate({token:'fakeOAuthToken123',request:async()=>{
      calls++
      if (calls===1) return Response.json({items:[{id:channel.id,snippet:{title:channel.name}}]})
      return new Response(null,{headers:{location:'https://example.com/upload/youtube/v3/videos?upload_id=test'}})
    }})
    await assert.rejects(api.upload({clip,title:'Launch',channelId:channel.id,root},signal()),/changed after preview/)
    assert.equal(calls,1)
    calls = 0
    const fresh = await inspectUploadFile(path,root)
    await assert.rejects(api.upload({clip:fresh,title:'Launch',channelId:channel.id,root},signal()),/trusted upload URL/)
    assert.equal(calls,2)
  } finally { await rm(root,{recursive:true,force:true}) }
})

test('creator drafts and tested Telegram starter are saved locally', async () => {
  const root = await mkdtemp(join(tmpdir(),'jarvis-creator-test-'))
  try {
    const flow = createCreatorWorkflows({enabled:true,draftRoot:root,reply:async(messages)=>{
      assert.match(messages[0].content,/shoe launch/)
      return {answer:'# Draft\nLaunch title'}
    }})
    const pack = await flow(creatorIntent('creator pack for a shoe launch'),signal())
    assert.match(pack.answer,/saved/)
    const draft = /<p class="hud-note">([^<]+)</.exec(pack.panel.html)?.[1]
    assert.match(await readFile(draft,'utf8'),/Launch title/)
    const bot = await flow(creatorIntent('Build a Telegram bot named lavish-demo'),signal())
    assert.match(bot.answer,/offline tests passed/)
    const directory = /<p class="hud-note">([^<]+)</.exec(bot.panel.html)?.[1]
    assert.match(await readFile(join(directory,'bot.mjs'),'utf8'),/TELEGRAM_BOT_TOKEN/)
  } finally { await rm(root,{recursive:true,force:true}) }
})

test('accepts natural Hinglish phrases for each workflow', () => {
  assert.deepEqual(creatorIntent('"clip.mp4" ko 2 se 12 tak trim karke YouTube pe "Launch" naam se upload kar do'), stage)
  assert.deepEqual(creatorIntent('Lavrisez ke liye marketing plan bana do'), {op:'pack',brief:'Lavrisez'})
  assert.deepEqual(creatorIntent('lavish-demo naam ka Telegram bot bana do'), {op:'bot',name:'lavish-demo'})
})
