import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import test from 'node:test'
import { attachCloudChat } from '../bridge/cloud-chat.mjs'
import { runWindowsDesktop } from '../bridge/windows-desktop.mjs'
import { appIntent, createWindowsApps } from '../bridge/windows-apps.mjs'
const signal=()=>new AbortController().signal

test('app phrases recognize Windows names without accepting URLs or filesystem paths',()=>{
  assert.deepEqual(appIntent('Jarvis, VS Code kholo'),{op:'open',name:'VS Code'})
  assert.deepEqual(appIntent('show installed apps'),{op:'find',name:''})
  assert.deepEqual(appIntent('find apps Chrome'),{op:'find',name:'Chrome'})
  assert.deepEqual(appIntent('open app 2'),{op:'pick',number:2})
  for(const text of ['open file:///C:/some-file.exe','open C:/some-file.exe','open https://example.com','open a; exit']) assert.equal(appIntent(text),null)
})

test('explicit exact open resolves an ID from the Start menu and launches without raw command strings',async()=>{
  const calls=[]
  const windowsApps=createWindowsApps({enabled:true,platform:'win32',run:async(data)=>{
    calls.push(data)
    return data.op==='apps-search'
      ? {ok:true,apps:[{name:'Google Chrome',id:'Chrome.App'},{name:'Google Chrome Dev',id:'Chrome.Dev'}]}
      : {ok:true}
  }})
  const result=await windowsApps(appIntent('Chrome kholo'),signal())
  assert.match(result.answer,/asked Windows to open Google Chrome/)
  assert.deepEqual(calls,[{op:'apps-search',query:'google chrome'},{op:'apps-launch',id:'Chrome.App',name:'Google Chrome'}])
})

test('search and ambiguous names never open anything until the user picks',async()=>{
  const records=[{name:'Mail <personal>',id:'Mail.1'},{name:'Mail extra',id:'Mail.2'}]
  const launch=[]
  let now=100
  const handler=createWindowsApps({enabled:true,platform:'win32',now:()=>now,run:async(data)=>{
    if(data.op==='apps-search')return {ok:true,apps:records}
    launch.push(data)
    return {ok:true}
  }})
  const result=await handler(appIntent('open Mail'),signal())
  assert.match(result.panel.html,/&lt;personal&gt;/)
  assert.equal(launch.length,0)
  await handler(appIntent('open app 2'),signal())
  assert.equal(launch[0].id,'Mail.2')
  await handler(appIntent('open app 1'),signal())
  assert.equal(launch.length,1)
  await handler(appIntent('find app Mail'),signal())
  now+=120001
  await handler(appIntent('open app 1'),signal())
  assert.equal(launch.length,1)
})

test('an unpaired HUD and cloud model never receive a Windows app listing',async()=>{
  const s=new EventEmitter()
  s.OPEN=s.readyState=1
  const frames=[]
  s.send=(msg)=>frames.push(JSON.parse(msg))
  attachCloudChat(s,{reply:()=>assert.fail('Installed apps must not reach the model')})
  s.emit('message',JSON.stringify({type:'ask',id:'find',text:'find app Chrome'}))
  await new Promise(setImmediate)
  assert.match(frames[0].delta,/Start-JARVIS-Desktop/)
  const disabled=createWindowsApps({enabled:false,platform:'win32',run:()=>assert.fail('Disabled catalog must not run')})
  assert.match((await disabled(appIntent('show apps'),signal())).answer,/Start-JARVIS-Desktop/)
})

test('native Windows can read the app catalog without launching anything',
  {skip:process.platform!=='win32'},async()=>{
    const result=await runWindowsDesktop({op:'apps-search',query:'__jarvis_nonexistent_app__'},signal())
    if(result.ok) assert.deepEqual(result.apps,[])
    else assert.equal(result.code,'catalog') // Headless Windows images may omit the Start-menu catalog.
  })
