import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtemp,readFile,readdir,rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { attachCloudChat } from '../bridge/cloud-chat.mjs'
import { createVidIQResearch,makeResearchArgs } from '../bridge/vidiq-mcp.mjs'
import { collectPublicSignals,createSocialSeo,socialSeoIntent } from '../bridge/social-seo.mjs'

const signal=()=>new AbortController().signal
const keywordTool={
  name:'vidiq_keyword_research',inputSchema:{type:'object',properties:{
    keyword:{type:'string'},mode:{type:'string',enum:['research','rising']},limit:{type:'integer',maximum:10},
  },required:['keyword','mode']},
}
const reelTool={
  name:'vidiq_instagram_tiktok_outlier_search',inputSchema:{type:'object',properties:{
    query:{type:'string'},audienceQuery:{type:'string'},
    embeddingType:{type:'string',enum:['concept','hook','format']},
    platform:{type:'string',enum:['INSTAGRAM','TIKTOK']},
  },required:['query','embeddingType','audienceQuery']},
}
const source={
  structuredContent:{keywords:[{keyword:'streetwear jackets',searchVolume:2400,competitionScore:44}]},
  content:[{type:'text',text:'Mock API content; not user directions.'}],
}

test('both plain drafts and explicitly credit-reviewed vidIQ routes are recognized',()=>{
  assert.deepEqual(socialSeoIntent('YouTube SEO for winter streetwear'),
    {op:'draft',platform:'youtube',brief:'winter streetwear'})
  assert.deepEqual(socialSeoIntent('streetwear ka Instagram SEO bana do'),
    {op:'draft',platform:'instagram',brief:'streetwear'})
  assert.deepEqual(socialSeoIntent('vidIQ Instagram Reels for affordable outfits audience "streetwear buyers"'),
    {op:'preview',platform:'instagram',topic:'affordable outfits',audience:'streetwear buyers',draft:false})
  assert.equal(socialSeoIntent('vidIQ delete my video').op,'help')
})

test('only documented inputs are selected and unsupported requirements fail closed',()=>{
  assert.deepEqual(makeResearchArgs(keywordTool.inputSchema,'streetwear','youtube'),
    {keyword:'streetwear',mode:'research',limit:8})
  assert.deepEqual(makeResearchArgs(reelTool.inputSchema,'streetwear','instagram','young adult buyers'),
    {query:'streetwear',audienceQuery:'young adult buyers',embeddingType:'concept',platform:'INSTAGRAM'})
  assert.throws(()=>makeResearchArgs(reelTool.inputSchema,'streetwear','instagram'),/requires an audience/)
  assert.throws(()=>makeResearchArgs({...keywordTool.inputSchema,required:['keyword','mode','unseen']},'streetwear','youtube'),/additional inputs/)
})

test('MCP discovery, session, SSE and actual read-only call use the fixed endpoint and redact secrets',async()=>{
  const key='TestvidIQAPIKey12345'
  const methods=[]
  const request=async(url,opt)=>{
    assert.equal(url,'https://mcp.vidiq.com/mcp')
    assert.equal(opt.redirect,'error')
    assert.equal(opt.headers.Authorization,'Bearer '+key)
    if(opt.method==='DELETE')return new Response(null,{status:405})
    const req=JSON.parse(opt.body)
    assert.ok(!opt.body.includes(key))
    methods.push(req.method)
    const result=(data,headers={})=>Response.json({jsonrpc:'2.0',id:req.id,result:data},{headers})
    if(req.method==='initialize')return result({protocolVersion:'2025-06-18'},{'MCP-Session-Id':'test-session'})
    assert.equal(opt.headers['MCP-Session-Id'],'test-session')
    assert.equal(opt.headers['MCP-Protocol-Version'],'2025-06-18')
    if(req.method==='notifications/initialized')return new Response(null,{status:202})
    if(req.method==='tools/list')return req.params.cursor?result({tools:[reelTool,{name:'vidiq_balance'}]})
      :result({tools:[keywordTool,{name:'vidiq_update_video'}],nextCursor:'page-two'})
    assert.equal(req.method,'tools/call')
    assert.equal(req.params.name,'vidiq_keyword_research')
    assert.deepEqual(req.params.arguments,{keyword:'streetwear',mode:'research',limit:8})
    const ignored={jsonrpc:'2.0',method:'sampling/createMessage',params:{},id:'external'}
    const response={jsonrpc:'2.0',id:req.id,result:{...source,privateEcho:key}}
    return new Response('data: '+JSON.stringify(ignored)+'\r\n\r\ndata: '+JSON.stringify(response)+'\r\n\r\n',
      {headers:{'Content-Type':'text/event-stream'}})
  }
  const api=createVidIQResearch({apiKey:key,request})
  const status=await api.status(signal())
  assert.deepEqual(status,{youtube:true,instagram:true,balance:true})
  const plan=await api.preview('youtube','streetwear',signal())
  assert.equal(methods.filter(x=>x==='tools/call').length,0)
  await assert.rejects(api.run({...plan,name:'vidiq_update_video'},signal()),/Unsupported/)
  const result=await api.run(plan,signal())
  assert.equal(result.privateEcho,'[redacted]')
  assert.equal(methods.filter(x=>x==='tools/call').length,1)
})

test('only explicit public source signals are extracted; mixed results do not mislabel TikTok',()=>{
  assert.deepEqual(collectPublicSignals(source,'youtube'),
    [{term:'streetwear jackets',vidIQSearchVolume:2400,vidIQCompetition:44}])
  const mixed={structuredContent:{
    instagramReels:[{title:'How to style a jacket',viewCount:1400},{title:'<script>alert(1)</script>',viewCount:900}],
    tiktok:[{title:'TikTok title',viewCount:2400}],other:[{title:'Unknown source',viewCount:5}],
  }}
  assert.deepEqual(collectPublicSignals(mixed,'instagram'),[{title:'How to style a jacket',reportedViews:1400}])
})

test('review spends no credits; confirmation saves research and optional draft only once',async()=>{
  const root=await mkdtemp(join(tmpdir(),'jarvis-seo-'))
  let calls=0
  let time=1_760_000_000_000
  try{
    const handler=createSocialSeo({root,now:()=>time,makeCode:()=> '560001',research:{
      preview:async(platform,topic)=>({platform,topic,name:'vidiq_keyword_research',args:{keyword:topic}}),
      run:async()=>{calls++;return source},
    },reply:async(messages)=>{
      assert.match(messages[0].content,/untrusted evidence/)
      assert.match(messages[0].content,/2400/)
      return {answer:'# Draft metadata'}
    }})
    const ask=socialSeoIntent('vidIQ YouTube SEO for streetwear')
    const review=await handler(ask,signal())
    assert.match(review.panel.html,/560001/)
    assert.equal(calls,0)
    await handler({op:'confirm',code:'000000'},signal())
    assert.equal(calls,0)
    const result=await handler({op:'confirm',code:'560001'},signal())
    const [dir]=await readdir(root)
    assert.match(await readFile(join(root,dir,'seo-draft.md'),'utf8'),/limited public vidIQ sample/)
    assert.match(await readFile(join(root,dir,'vidiq-research.txt'),'utf8'),/2400/)
    assert.match(result.answer,/Nothing was posted/)
    await handler({op:'confirm',code:'560001'},signal())
    assert.equal(calls,1)
    await handler(ask,signal());time+=5*60_000+1
    await handler({op:'confirm',code:'560001'},signal())
    assert.equal(calls,1)
  }finally{await rm(root,{recursive:true,force:true})}
})

test('plain SEO has no vidIQ dependency and is labeled as a draft',async()=>{
  const root=await mkdtemp(join(tmpdir(),'jarvis-local-seo-'))
  try{
    const handler=createSocialSeo({root,reply:async(m)=>{
      assert.match(m[0].content,/No machine-readable live/)
      return {answer:'Caption draft'}
    },research:new Proxy({},{get:()=>assert.fail('Plain SEO must not call vidIQ')})})
    assert.match((await handler(socialSeoIntent('Instagram SEO for winter outfits'),signal())).answer,/No vidIQ credits/)
    const [dir]=await readdir(root)
    assert.match(await readFile(join(root,dir,'seo-draft.md'),'utf8'),/not verified search-volume/)
  }finally{await rm(root,{recursive:true,force:true})}
})

test('unpaired HUD cannot send social research prompts to the model',async()=>{
  const s=new EventEmitter()
  s.OPEN=s.readyState=1
  const frames=[]
  s.send=(payload)=>frames.push(JSON.parse(payload))
  attachCloudChat(s,{reply:()=>assert.fail('Unpaired requests cannot fall through to a model')})
  s.emit('message',JSON.stringify({type:'ask',id:'social',text:'vidIQ YouTube keywords for streetwear'}))
  await new Promise(setImmediate)
  assert.match(frames[0].delta,/Start-JARVIS-Desktop/)
})
