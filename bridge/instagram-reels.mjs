import { open } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { inspectUploadFile } from './youtube-private.mjs'

const host = 'https://graph.facebook.com'
const validId = (x) => typeof x === 'string' && /^\d{6,30}$/.test(x)
const validName = (x) => typeof x === 'string' && /^[\w.]{1,30}$/.test(x)
const validCaption = (x) => typeof x==='string' && x.trim().length>0 && [...x].length<=2200
  && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(x)
export { validCaption }

export function createInstagramReels({token,version='v27.0',request=fetch,wait=(ms,signal)=>delay(ms,undefined,{signal})}={}) {
  const secret=token?.trim()
  const connected=typeof secret==='string'&&/^[\w.\-~+/=]{12,4096}$/.test(secret)&&/^v\d{2}\.0$/.test(version)
  function options(signal, timeout, headers={}) {
    if(!connected) throw new Error('Connect a Facebook Page access token for your Instagram professional account. See the README.')
    return {redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(timeout)]),
      headers:{Authorization:'Bearer '+secret,...headers}}
  }
  async function json(url, settings, label) {
    const res=await request(url,settings)
    if(!res.ok) throw new Error('Instagram '+label+' failed (HTTP '+res.status+'). Check Meta access and permissions.')
    const data=await res.json()
    if(!data || typeof data!=='object' || data.error) throw new Error('Instagram '+label+' did not return an expected result.')
    return data
  }
  function url(path,params={}) {
    const u=new URL(host+'/'+version+'/'+path)
    for(const [k,v] of Object.entries(params))u.searchParams.set(k,v)
    return u
  }
  async function account(signal) {
    const page=await json(url('me',{fields:'id,instagram_business_account{id,username}'}),options(signal,12_000),'account lookup')
    const ig=page.instagram_business_account
    if(!validId(page.id)||!validId(ig?.id)||!validName(ig?.username)) {
      throw new Error('This Page token did not identify a linked Instagram professional account.')
    }
    return {id:ig.id,name:ig.username,page:page.id}
  }
  async function recent(accountId,signal) {
    if(!validId(accountId)) throw new Error('Invalid Instagram account.')
    const result=await json(url(accountId+'/media',{fields:'timestamp,media_product_type,like_count,comments_count',limit:'50'}),
      options(signal,12_000),'recent Reel lookup')
    return Array.isArray(result.data)?result.data.slice(0,50):[]
  }
  async function publish({account:approved,clip,caption,root,ai=false},signal) {
    if(!validCaption(caption)) throw new Error('Use an Instagram caption of 1–2,200 characters.')
    const verified=await account(signal)
    if(verified.id!==approved.id||verified.name!==approved.name||verified.page!==approved.page) {
      throw new Error('The approved Instagram account changed. Prepare another review.')
    }
    const current=await inspectUploadFile(clip.file,root)
    for(const key of ['file','size','mtime','inode','dev']) if(current[key]!==clip[key]) {
      throw new Error('The approved video changed. Prepare another review.')
    }
    const handle=await open(clip.file,'r')
    let container
    try {
      const st=await handle.stat()
      if(st.size!==clip.size||st.mtimeMs!==clip.mtime||st.ino!==clip.inode||st.dev!==clip.dev) {
        throw new Error('The approved video changed. Prepare another review.')
      }
      const init=options(signal,18_000,{'Content-Type':'application/json'})
      const created=await json(url(verified.id+'/media'),{
        ...init,method:'POST',body:JSON.stringify({
          media_type:'REELS',upload_type:'resumable',caption,...(ai?{is_ai_generated:true}:{}),
        }),
      },'container creation')
      if(!validId(created.id)) throw new Error('Instagram did not return a valid upload container.')
      container=created.id
      const body=handle.createReadStream({autoClose:false,start:0,end:clip.size-1})
      let result
      try {
        const upload=options(signal,75_000,{
          Authorization:'OAuth '+secret,offset:'0',file_size:String(clip.size),
          'Content-Type':'application/octet-stream','Content-Length':String(clip.size),
        })
        // The host and path are constructed locally, never from a response URL.
        result=await json('https://rupload.facebook.com/ig-api-upload/'+version+'/'+container,{
          ...upload,method:'POST',duplex:'half',body,
        },'video transfer')
      } finally { if(!body.readableEnded) body.destroy() }
      if(result.success!==true) throw new Error('Instagram did not confirm the video transfer.')
    } finally { await handle.close() }

    let ready=false
    for(let attempt=0;attempt<5;attempt++){
      const status=await json(url(container,{fields:'status_code'}),options(signal,12_000),'video processing check')
      if(status.status_code==='FINISHED'){ready=true;break}
      if(!['IN_PROGRESS','CREATED'].includes(status.status_code)) throw new Error('Instagram could not finish processing this video.')
      if(attempt<4) await wait(60_000,signal)
    }
    if(!ready) throw new Error('Instagram is still processing this video. Nothing was published by JARVIS.')
    signal.throwIfAborted()
    let output
    try {
      output=await json(url(verified.id+'/media_publish'),{
        ...options(signal,25_000,{'Content-Type':'application/json'}),method:'POST',body:JSON.stringify({creation_id:container}),
      },'publishing')
      if(!validId(output.id)) throw new Error('Missing published Reel ID.')
    } catch {
      throw new Error('Instagram publication could not be verified. Check your profile before retrying.')
    }
    let permalink
    try {
      const media=await json(url(output.id,{fields:'id,permalink,media_product_type'}),options(signal,10_000),'published Reel lookup')
      const u=new URL(media.permalink)
      if(media.id===output.id&&u.protocol==='https:'&&['www.instagram.com','instagram.com'].includes(u.hostname)
        &&/^\/(reel|p)\/[\w-]+\/?$/.test(u.pathname)&&!u.username&&!u.password&&!u.port) {
        permalink=u.origin+u.pathname
      }
    } catch { /* A successful publish ID is enough; a link is supplemental. */ }
    return {id:output.id,permalink}
  }
  return {account,recent,publish}
}
