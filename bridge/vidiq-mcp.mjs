const endpoint='https://mcp.vidiq.com/mcp'
const protocols=new Set(['2025-11-25','2025-06-18','2025-03-26'])
const names={
  youtube:['vidiq_keyword_research','keyword_research'],
  instagram:['vidiq_instagram_tiktok_outlier_search','instagram_tiktok_outlier_search'],
  balance:['vidiq_balance','balance'],
}
const maxResponse=768*1024

async function decodeResponse(response,id) {
  const mime=response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()
  if(!['application/json','text/event-stream'].includes(mime)||!response.body){
    throw new Error('vidIQ did not return an MCP response.')
  }
  const reader=response.body.getReader()
  const decoder=new TextDecoder()
  let bytes=0
  let buffer=''
  let fields=[]
  function parseEvent(){
    if(!fields.length)return null
    const data=fields.join('\n');fields=[]
    try{
      const frame=JSON.parse(data)
      return frame?.jsonrpc==='2.0'&&frame.id===id?frame:null
    }catch{return null}
  }
  const processLine=(line)=>{
    const value=line.replace(/\r$/,'')
    if(!value)return parseEvent()
    if(value.startsWith('data:'))fields.push(value.slice(5).trimStart())
    return null
  }
  try{
    for(;;){
      const {done,value}=await reader.read()
      if(done){
        buffer+=decoder.decode()
        if(mime==='application/json')return JSON.parse(buffer)
        if(buffer) {
          const f=processLine(buffer)
          if(f)return f
        }
        const f=parseEvent()
        if(f)return f
        throw new Error('vidIQ ended the stream without a matching response.')
      }
      bytes+=value.byteLength
      if(bytes>maxResponse)throw new Error('vidIQ returned too much data for one research request.')
      buffer+=decoder.decode(value,{stream:true})
      if(mime==='text/event-stream'){
        let i
        while((i=buffer.indexOf('\n'))>=0){
          const frame=processLine(buffer.slice(0,i))
          buffer=buffer.slice(i+1)
          if(frame)return frame
        }
      }
    }
  }finally{await reader.cancel().catch(()=>{})}
}

async function openClient(token,request,signal){
  if(!token||!/^\S{12,4096}$/.test(token)||/[\x00-\x1f\x7f]/.test(token))throw new Error('Set a vidIQ API key locally in .env.local first.')
  let session
  let protocol='2025-11-25'
  let nextId=1
  function headers(){
    return {Authorization:'Bearer '+token,Accept:'application/json, text/event-stream','Content-Type':'application/json',
      ...(session?{'MCP-Session-Id':session}:{}),'MCP-Protocol-Version':protocol}
  }
  async function rpc(method,params,notify=false){
    const id=notify?undefined:nextId++
    const r=await request(endpoint,{method:'POST',headers:headers(),redirect:'error',
      signal:AbortSignal.any([signal,AbortSignal.timeout(method==='tools/call'?60_000:12_000)]),
      body:JSON.stringify({jsonrpc:'2.0',id,method,params}),
    })
    if(!r.ok){
      void r.body?.cancel().catch(()=>{})
      if(r.status===401||r.status===403)throw new Error('vidIQ rejected the integration key or access. Check Account Settings → MCP.')
      throw new Error('vidIQ returned HTTP '+r.status+'. No automatic retry was made.')
    }
    if(notify){await r.body?.cancel().catch(()=>{});return}
    const nextSession=r.headers.get('MCP-Session-Id')
    if(nextSession&&!session){
      if(!/^[!-~]{1,240}$/.test(nextSession))throw new Error('vidIQ returned an invalid session identifier.')
      session=nextSession
    }
    const out=await decodeResponse(r,id)
    if(out?.jsonrpc!=='2.0'||out.id!==id||out.error||!Object.hasOwn(out,'result'))throw new Error('vidIQ rejected or could not complete this MCP request.')
    return out.result
  }
  const init=await rpc('initialize',{protocolVersion:protocol,capabilities:{},clientInfo:{name:'JARVIS vidIQ research',version:'1.0.0'}})
  if(!protocols.has(init?.protocolVersion))throw new Error('This vidIQ MCP protocol version is not supported.')
  protocol=init.protocolVersion
  await rpc('notifications/initialized',{},true)
  async function close(){
    if(!session)return
    try{
      const r=await request(endpoint,{method:'DELETE',headers:headers(),redirect:'error',signal:AbortSignal.timeout(2500)})
      await r.body?.cancel().catch(()=>{})
    }catch{/* Some MCP servers do not support DELETE. */}
  }
  async function tools(){
    const result=[]
    let cursor
    for(let i=0;i<6;i++){
      const page=await rpc('tools/list',cursor?{cursor}:{})
      if(!Array.isArray(page?.tools))throw new Error('vidIQ did not report its tool catalog.')
      result.push(...page.tools.filter(x=>typeof x?.name==='string'&&Object.values(names).some(group=>group.includes(x.name))))
      cursor=page.nextCursor
      if(!cursor)break
      if(typeof cursor!=='string'||cursor.length>1024)throw new Error('Invalid vidIQ catalog cursor.')
    }
    return result
  }
  const call=(name,args)=>{
    if(!Object.values(names).some(group=>group.includes(name)))throw new Error('This vidIQ tool is outside the read-only research allowlist.')
    return rpc('tools/call',{name,arguments:args})
  }
  return {tools,call,close}
}

const seeds=['keyword','keywords','seed_keyword','seed_keywords','seedKeyword','seedKeywords','query','queries','search_query','searchQuery',
  'search_queries','search_term','search_terms','searchTerm','searchTerms','topic','topics','niche']
const limits=new Set(['limit','max_results','maxResults','result_limit','top_n','count','results_limit','num_results','maxVideos','number_of_results'])
const platforms=new Set(['platform','platforms','source','sources','social_platform','socialPlatform'])
function valueFromEnum(rule,want){
  if(rule.type==='string'||rule.type===undefined){
    return Array.isArray(rule.enum)?rule.enum.find(v=>typeof v==='string'&&v.toLowerCase()===want):want
  }
  if(rule.type==='array'){
    const str=valueFromEnum(rule.items??{},want)
    return str?[str]:undefined
  }
}
function topicValue(rule,topic){
  if(rule.type==='string'||rule.type===undefined){
    if(rule.enum||rule.const!==undefined)return undefined
    if(rule.minLength!==undefined&&topic.length<rule.minLength||rule.maxLength!==undefined&&topic.length>rule.maxLength)return undefined
    return topic
  }
  if(rule.type==='array'&&(rule.items?.type==='string'||!rule.items?.type)&&(!Number.isFinite(rule.minItems)||rule.minItems<=1)&&(!Number.isFinite(rule.maxItems)||rule.maxItems>=1)){
    const str=topicValue(rule.items??{},topic)
    return str?[str]:undefined
  }
  return undefined
}
export function makeResearchArgs(spec,topic,platform,audience){
  if(!spec||spec.type!=='object'||!spec.properties||typeof spec.properties!=='object'||Array.isArray(spec.properties)){
    throw new Error('The connected vidIQ tool has an unsupported input schema.')
  }
  const entries=Object.entries(spec.properties)
  const required=new Set(Array.isArray(spec.required)?spec.required:[])
  const input=Object.create(null)
  const seedFields=seeds.map(k=>entries.find(([name])=>name===k)).filter(Boolean)
  const requiredSeeds=seedFields.filter(([key])=>required.has(key))
  const picked=requiredSeeds.length?requiredSeeds:seedFields.slice(0,1)
  for(const [k,r] of picked){
    if(!r||typeof r!=='object')throw new Error('The connected vidIQ topic rule is unsupported.')
    const value=topicValue(r,topic)
    if(value!==undefined)input[k]=value
  }
  if(!Object.keys(input).length)throw new Error('The connected vidIQ tool does not expose a supported text topic input.')
  for(const [k,r] of entries){
    if(!r||typeof r!=='object')continue
    if(k==='mode'&&platform==='youtube'){
      const v=valueFromEnum(r,'research')
      if(v!==undefined)input[k]=v
    }
    if((k==='embeddingType'||k==='embedding_type')&&platform==='instagram'){
      const v=valueFromEnum(r,'concept')
      if(v!==undefined)input[k]=v
    }
    if((k==='audienceQuery'||k==='audience_query')&&platform==='instagram'&&audience){
      const v=topicValue(r,audience)
      if(v!==undefined)input[k]=v
    }
    if(platforms.has(k)){
      const v=valueFromEnum(r,platform)
      if(v!==undefined)input[k]=v
    }
    if(limits.has(k)&&(r.type==='integer'||r.type==='number')){
      const max=Number.isFinite(r.maximum)?Math.min(r.maximum,12):12
      const min=Number.isFinite(r.minimum)?r.minimum:1
      if(max>=min)input[k]=Math.min(Math.max(8,min),max)
    }
  }
  if([...required].some(k=>['audienceQuery','audience_query'].includes(k)&&!Object.hasOwn(input,k))) {
    throw new Error('This Instagram research requires an audience. Add audience "your target audience" to the command.')
  }
  if([...required].some(k=>!Object.hasOwn(input,k)))throw new Error('The connected vidIQ tool needs additional inputs not supported by this workflow.')
  return {...input}
}
const selected=(tools,kind)=>names[kind].map(n=>tools.find(t=>t.name===n)).find(Boolean)
const equal=(a,b)=>JSON.stringify(Object.entries(a).sort())===JSON.stringify(Object.entries(b).sort())
export function createVidIQResearch({apiKey,request=fetch}={}){
  const token=apiKey?.trim()
  async function withClient(signal,fn){
    const client=await openClient(token,request,signal)
    try{return await fn(client)}finally{await client.close()}
  }
  const stripToken=(result)=>JSON.parse(JSON.stringify(result).split(token).join('[redacted]'))
  return {
    status:(signal)=>withClient(signal,async(c)=>{
      const ts=await c.tools()
      return {youtube:Boolean(selected(ts,'youtube')),instagram:Boolean(selected(ts,'instagram')),balance:Boolean(selected(ts,'balance'))}
    }),
    balance:(signal)=>withClient(signal,async(c)=>{
      const ts=await c.tools()
      const available=selected(ts,'balance')
      if(!available)throw new Error('This connection does not expose the free balance check.')
      const r=await c.call(available.name,{})
      if(r?.isError)throw new Error('vidIQ did not return a credit balance.')
      return stripToken(r)
    }),
    preview:(platform,topic,signal,audience)=>withClient(signal,async(c)=>{
      if(!['youtube','instagram'].includes(platform))throw new Error('Unsupported vidIQ platform.')
      const entry=selected(await c.tools(),platform)
      if(!entry)throw new Error('This vidIQ key does not expose that research tool.')
      return {platform,topic,audience,name:entry.name,args:makeResearchArgs(entry.inputSchema,topic,platform,audience)}
    }),
    run:(plan,signal)=>withClient(signal,async(c)=>{
      if(!['youtube','instagram'].includes(plan.platform)||!names[plan.platform].includes(plan.name))throw new Error('Unsupported vidIQ research workflow.')
      const entry=(await c.tools()).find(t=>t.name===plan.name)
      if(!entry||!equal(plan.args,makeResearchArgs(entry.inputSchema,plan.topic,plan.platform,plan.audience)))throw new Error('The vidIQ tool changed; request a new review before using credits.')
      const r=await c.call(entry.name,plan.args)
      if(r?.isError)throw new Error('vidIQ did not complete the research. Check your credits before retrying.')
      return stripToken(r)
    }),
  }
}
