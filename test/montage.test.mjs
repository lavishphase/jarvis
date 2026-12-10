import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createEditQueue, editIntent } from '../bridge/edit-queue.mjs'
import { allocateClips, parseCaptions, planMontage, renderGraph } from '../bridge/montage.mjs'
import { creatorIntent } from '../bridge/creator-workflows.mjs'

const signal=()=>new AbortController().signal

test('natural request chooses final by default; preview, status and upload are distinct',()=>{
  assert.deepEqual(editIntent('Jarvis, edit project "Lavrisez" into a 15-second Short'),{
    op:'start',project:'Lavrisez',seconds:15,orientation:'vertical',style:'dynamic',final:true,
  })
  assert.deepEqual(editIntent('preview project "Ad cut" as a 30 second landscape video cinematic'),{
    op:'start',project:'Ad cut',seconds:30,orientation:'landscape',style:'cinematic',final:false,
  })
  assert.equal(editIntent('"Lavrisez" ka 15-second Short bana do').final,true)
  assert.equal(editIntent('edit project "../other" as a 15-second Short').op,'help')
  assert.deepEqual(editIntent('status edit a10abac0'),{op:'status',id:'a10abac0'})
  assert.deepEqual(creatorIntent('upload edit a10abac0 to YouTube as "My final cut"'),{op:'prepare',editId:'a10abac0',title:'My final cut'})
})

test('captions parse safely; shorter clips yield their unused time to longer sources',()=>{
  const caps=parseCaptions('1\n00:00:01,500 --> 00:00:04,000\n<i>Hello</i> {\\b1}\nFrom Lavrisez\n')
  assert.equal(caps.length,1)
  assert.equal(caps[0].start,1.5)
  assert.equal(caps[0].end,4)
  assert.doesNotMatch(caps[0].text,/\{|<i>|\\b1/)
  assert.deepEqual(allocateClips([{available:2},{available:10}],8,0),[2,6])
})

test('planner finds optional assets and owns all FFmpeg switches',async()=>{
  const root=await mkdtemp(join(tmpdir(),'jarvis-test-montage-'))
  try{
    const path=join(root,'Brand')
    await mkdir(path)
    for(const name of ['00 Start.mp4','01 End.mkv','logo.png','music.mp3']) await writeFile(join(path,name),'mock')
    await writeFile(join(path,'captions.srt'),'1\n00:00:01,000 --> 00:00:02,000\nCaption')
    await writeFile(join(path,'edit.json'),JSON.stringify({
      brand:'{Untrusted} BRAND',hook:'Hook',endCard:'Buy now',
      order:['01 End.mkv','00 Start.mp4'],
    }))
    const runner=async(exe,args)=>{
      assert.equal(exe,'ffprobe')
      assert.equal(args[args.indexOf('-protocol_whitelist')+1],'file')
      return JSON.stringify({streams:[{codec_type:'video',width:320,height:200},{codec_type:'audio'}],format:{duration:5}})
    }
    const plan=await planMontage({root,project:'Brand',seconds:8,orientation:'vertical',style:'dynamic'},signal(),runner)
    assert.equal(plan.clips[0].name,'01 End.mkv')
    assert.equal(plan.brand,'Untrusted BRAND')
    assert.equal(plan.captions.length,1)
    assert.equal(plan.music.name,'music.mp3')
    const {graph,inputs}=renderGraph(plan,360,640)
    assert.match(graph,/xfade/)
    assert.match(graph,/acrossfade/)
    assert.match(graph,/sidechaincompress/)
    assert.match(graph,/ass=overlays.ass/)
    assert.ok(inputs.includes(join(await realpath(path),'logo.png')))
    assert.doesNotMatch(graph,/Buy now|Untrusted/)
    assert.match(await readFile(join(path,'edit.json'),'utf8'),/Untrusted/)
  }finally{await rm(root,{recursive:true,force:true})}
})

test('preview and final run as jobs; only final can enter upload',async()=>{
  const editor=createEditQueue({
    id:()=> 'a10abac0', plan:async()=>({}),
    render:async(_plan,{preview})=>({output:preview?'preview.mp4':'final.mp4',width:preview?360:1080,height:preview?640:1920,duration:15,report:'edit.json'}),
  })
  const panels=[]
  const detach=editor.subscribe(p=>panels.push(p))
  editor.handle(editIntent('preview project "Ad cut" as a 15-second Short'))
  await new Promise(setImmediate)
  assert.equal(editor.output('a10abac0'),null)
  assert.match(panels[0].html,/Preview ready/)
  editor.handle(editIntent('export edit a10abac0'))
  await new Promise(setImmediate)
  assert.equal(editor.output('a10abac0'),'final.mp4')
  assert.match(panels[1].html,/Final ready/)
  detach()
})
