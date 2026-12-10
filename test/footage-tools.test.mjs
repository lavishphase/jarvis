import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createFootageTools, footageIntent, footageMarkers } from '../bridge/footage-tools.mjs'

const ff = (bin,args) => execFileSync(bin,args,{stdio:['ignore','pipe','pipe'],timeout:15000})
const supportsFixture = (() => {
  try {
    const encoders = ff('ffmpeg',['-hide_banner','-encoders']).toString()
    return encoders.includes('libx264') && encoders.includes('mjpeg') && !!ff('ffprobe',['-version']).length
  } catch { return false }
})()
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(),'jarvis-footage-test-'))
  t.after(() => rm(root,{recursive:true,force:true}))
  return root
}
const exportPath = (result) => result.answer.match(/(?:Report|Saved): (.+)$/m)?.[1]

test('requires an explicit footage command and parses bounded marker logs', () => {
  assert.deepEqual(footageIntent('Jarvis, footage scenes "my clip.mp4"'),{op:'scenes',name:'my clip.mp4'})
  assert.equal(footageIntent('Please explain how a camera works.'),null)
  assert.deepEqual(footageMarkers([
    '[scdet @ 0x1] lavfi.scd.score: 20, lavfi.scd.time: 1.2',
    '[scdet @ 0x1] lavfi.scd.score: 20, lavfi.scd.time: 200',
    '[silencedetect @ 1] silence_start: -0.001',
    '[silencedetect @ 1] silence_end: 1 | silence_duration: 1',
    '[silencedetect @ 1] silence_start: 2.5',
  ].join('\n'),4),{scenes:[1.2],silence:[[0,1],[2.5,4]]})
})

test('refuses paths and device names; uses local executables, bounded formats and no shell', async (t) => {
  const root = await fixture(t)
  await writeFile(join(root,'normal.mp4'),'test')
  const calls = []
  const tools = createFootageTools({root,command:async (bin,args,options) => {
    calls.push([bin,args,options])
    if (bin === 'ffprobe') return {stdout:JSON.stringify({format:{duration:3},streams:[{codec_type:'video',width:160,height:90,codec_name:'h264'}]})}
    throw new Error('failed encode')
  }})
  for (const name of ['../normal.mp4','CON.mp4','https://example.test/t.mp4','C:\\temp\\a.mp4']) {
    assert.match((await tools({op:'inspect',name})).answer,/Use footage/)
  }
  assert.equal(calls.length,0)
  assert.match((await tools({op:'inspect',name:'normal.mp4'})).answer,/160×90/)
  const [exe, args, options] = calls[0]
  assert.equal(exe,'ffprobe')
  assert.equal(options.shell,false)
  assert.ok(args.includes('-enable_drefs'))
  assert.deepEqual(args.slice(2,8),['-protocol_whitelist','file','-f','mov','-enable_drefs','0'])
  assert.match((await tools({op:'vertical',name:'normal.mp4'})).answer,/No output was kept/)
  assert.deepEqual(await readdir(root),['normal.mp4'])
})

test('detects real cuts and silence, exports verified artifacts, leaves source unchanged', {skip:!supportsFixture}, async (t) => {
  const root = await fixture(t)
  const name = 'talk clip.mp4'
  const source = join(root,name)
  ff('ffmpeg',['-v','error','-f','lavfi','-i','color=black:size=160x90:rate=12:d=2',
    '-f','lavfi','-i','color=white:size=160x90:rate=12:d=2',
    '-f','lavfi','-i','aevalsrc=if(between(t\\,1\\,3)\\,0.5*sin(2*PI*440*t)\\,0):s=48000:d=4',
    '-filter_complex','[0:v][1:v]concat=n=2:v=1:a=0[v]',
    '-map','[v]','-map','2:a','-c:v','libx264','-c:a','aac',source])
  const original = await readFile(source)
  const tools = createFootageTools({root})
  const get = async (op) => {
    const result = await tools({op,name})
    const output = exportPath(result)
    assert.ok(output,result.answer)
    return output
  }
  const scenes = JSON.parse(await readFile(await get('scenes'),'utf8'))
  assert.ok(scenes.cutsSeconds.some((n) => Math.abs(n-2) < .15),JSON.stringify(scenes))
  const quiet = JSON.parse(await readFile(await get('silence'),'utf8'))
  assert.equal(quiet.silenceSeconds.length,2,JSON.stringify(quiet))
  const trim = await get('trim pauses')
  const duration = +ff('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',trim]).toString()
  assert.ok(duration > 2 && duration < 2.6,String(duration))
  const thumb = await readFile(await get('thumbnail'))
  assert.equal(thumb.subarray(0,2).toString('hex'),'ffd8')
  const wav = await readFile(await get('audio'))
  assert.equal(wav.subarray(0,4).toString(),'RIFF')
  const dims = ff('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=p=0',await get('vertical')]).toString().trim()
  assert.equal(dims,'720,1280')
  assert.deepEqual(await readFile(source),original)
})
