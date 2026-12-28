// Fetch public text only. Never follow URLs from post bodies, embeds or feed metadata.
import { link } from './social-link.js'

const channelId=/^UC[\w-]{22}$/
const profileError='Use a Bluesky handle, a mastodon.social profile, a YouTube channel ID or a video link. For other posts, use Add link.'
const isVideo=url=>url.startsWith('https://youtube.com/watch?v=')

function parseSource(token){
  if(/^https:\/\//i.test(token)){
    let url
    try{url=new URL(token)}catch{throw Error(profileError)}
    if(url.username||url.password||url.port||/\\/.test(token))throw Error('Use a public HTTPS link without credentials.')
    const host=url.hostname.replace(/^www\./,'')
    const path=url.pathname.replace(/\/$/,'')
    if(['youtube.com','m.youtube.com'].includes(host)&&path.startsWith('/channel/'))token='youtube:'+path.slice(9)
    else if(host==='bsky.app'&&path.startsWith('/profile/'))token='bluesky:'+path.slice(9)
    else if(host==='mastodon.social'&&path.startsWith('/@'))token='mastodon:'+path.slice(2)
    else if(['youtube.com','m.youtube.com','youtu.be'].includes(host)){
      const item=link(token)
      if(!item.parentUrl&&isVideo(item.url))return item.url
      throw Error('Paste a YouTube video link. For a particular comment, use Add link.')
    }else throw Error(profileError)
  }
  if(channelId.test(token))return 'youtube:'+token
  if(token.startsWith('youtube:')&&channelId.test(token.slice(8)))return token
  const lower=token.toLowerCase()
  const mastodon=/^(?:mastodon:@?(\w{1,30})|@?(\w{1,30})@mastodon\.social)$/.exec(lower)
  if(mastodon)return 'mastodon:'+(mastodon[1]||mastodon[2])
  const name=lower.replace(/^bluesky:/,'').replace(/^@/,'')
  if(name.length<=253&&name.includes('.')&&
     name.split('.').every(part=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part)))return 'bluesky:'+name
  throw Error(profileError)
}

// Video links are transient. Only canonical account names belong in guide backups.
export function parseSources(input){
  if(typeof input!=='string'||input.length>24000)throw Error(profileError)
  const accounts=[],videos=[]
  for(const token of input.split(/[\s,;]+/).filter(Boolean)){
    const source=parseSource(token),list=isVideo(source)?videos:accounts
    if(!list.includes(source))list.push(source)
    if(accounts.length>5||videos.length>10)throw Error('Choose up to five accounts and ten video links.')
  }
  if(!accounts.length&&!videos.length)throw Error('Paste a profile or a video link first.')
  return {accounts,videos}
}
export function parseAccounts(input){
  const {accounts,videos}=parseSources(input)
  if(videos.length)throw Error('Save profiles only. Video links stay in this tab.')
  return accounts
}
export function feedLink(account){
  if(!/^youtube:UC[\w-]{22}$/.test(account))throw Error('Use a YouTube channel ID starting with UC.')
  return 'https://www.youtube.com/feeds/videos.xml?channel_id='+account.slice(8)
}

const endpoints={
  bluesky:'https://public.api.bsky.app/xrpc/app.bsky.feed.',
  mastodon:'https://mastodon.social/api/v1/',
  youtube:'https://www.youtube.com/oembed'
}
const maxResponse=2*1024*1024
class ReadError extends Error {
  constructor(message,stopService=true){super(message);this.stopService=stopService}
}
function check(signal){
  if(signal?.aborted)throw signal.reason||new DOMException('Reading stopped.','AbortError')
}
function client(signal){
  const deadline=Date.now()+45000
  let remainingBytes=8*1024*1024
  return async(platform,path,params={})=>{
    check(signal)
    const remaining=deadline-Date.now()
    if(remaining<=0)throw new ReadError('The read reached its time limit.')
    if(remainingBytes<=0)throw new ReadError('The read reached its download limit.')
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),Math.min(remaining,8000))
    const stop=()=>controller.abort()
    signal?.addEventListener('abort',stop,{once:true})
    try{
      const url=new URL(endpoints[platform]+path)
      url.search=new URLSearchParams(params)
      const res=await fetch(url.href,{
        method:'GET',mode:'cors',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
        cache:'no-store',headers:{Accept:'application/json'},signal:controller.signal
      })
      if(res.status===429)throw new ReadError('The service is limiting requests. Try again later.')
      if(res.status===401||res.status===403)throw new ReadError('The service blocked this public read.')
      if(res.status===404||res.status===400)throw new ReadError('This public source was unavailable.',false)
      if(!res.ok||res.redirected||!/^application\/json(?:\s*;|$)/i.test(res.headers.get('content-type')||'')||!res.body)
        throw new ReadError('The service did not return public post data.')
      if(Number(res.headers.get('content-length'))>Math.min(maxResponse,remainingBytes))
        throw new ReadError('The response was too large.')
      const reader=res.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true})
      let size=0,body=''
      for(;;){
        const {done,value}=await reader.read()
        check(controller.signal)
        if(done)break
        size+=value.byteLength
        remainingBytes-=value.byteLength
        if(size>maxResponse||remainingBytes<0)throw new ReadError('The response was too large.')
        body+=decoder.decode(value,{stream:true})
      }
      return JSON.parse(body+decoder.decode())
    }catch(err){
      check(signal)
      if(controller.signal.aborted)throw new ReadError('The request timed out.')
      if(err instanceof ReadError)throw err
      throw new ReadError('Could not read this service. Check your connection or import a file.')
    }finally{
      clearTimeout(timer)
      signal?.removeEventListener('abort',stop)
      controller.abort()
    }
  }
}
const metric=value=>Number.isSafeInteger(value)&&value>=0?value:null
function excerpt(value,limit=1000){
  if(typeof value!=='string')return ''
  const clean=value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\s]+/gu,' ').trim()
  return [...clean.slice(0,limit*2)].slice(0,limit).join('')
}
// Avoid creating an HTML document, even a detached one, from remote markup.
function mastodonText(html){
  if(typeof html!=='string')return ''
  const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '}
  return excerpt(html.replace(/<[^<>]*>/g,' ').replace(/&(amp|lt|gt|quot|apos|nbsp|#\d{1,7}|#x[\da-f]{1,6});/gi,(_,key)=>{
    if(!key.startsWith('#'))return entities[key.toLowerCase()]
    const n=/^#x/i.test(key)?parseInt(key.slice(2),16):Number(key.slice(1))
    return n<=0x10ffff?String.fromCodePoint(n):''
  }))
}
const numericId=id=>typeof id==='string'&&/^\d{1,20}$/.test(id)
const same=(a,b)=>typeof a==='string'&&a.toLowerCase()===b
function mastodon(post){
  const author=post?.account
  if(post?.visibility!=='public'||post.sensitive!==false||post.spoiler_text||post.reblog||post.filtered?.length||
    !numericId(post.id)||!numericId(author?.id)||author.suspended||author.limited||
    typeof author.acct!=='string'||!/^[\w.-]{1,100}(?:@[\w.-]{1,253})?$/.test(author.acct))return
  return {
    id:post.id,author:author.id,
    record:{url:'https://mastodon.social/@'+author.acct+'/'+post.id,summary:mastodonText(post.content),
      publishedAt:post.created_at,likes:metric(post.favourites_count),boosts:metric(post.reblogs_count),replies:metric(post.replies_count)}
  }
}
const labeled=labels=>labels!=null&&(!Array.isArray(labels)||labels.some(label=>label?.neg!==true))
function bluesky(post){
  const {author,uri,record}=post||{}
  const key=typeof uri==='string'&&/^at:\/\/(did:[\w.:-]{1,253})\/app\.bsky\.feed\.post\/([\w~-]{1,128})$/.exec(uri)
  if(!key||key[1]!==author?.did||!record||typeof record.text!=='string'||
    (record.$type&&record.$type!=='app.bsky.feed.post')||labeled(post.labels)||labeled(author.labels)||
    labeled(record.labels?.values))return
  return {
    id:uri,author:author.did,
    record:{url:'https://bsky.app/profile/'+key[1]+'/post/'+key[2],summary:excerpt(record.text),
      publishedAt:record.createdAt,likes:metric(post.likeCount),reposts:metric(post.repostCount),replies:metric(post.replyCount)}
  }
}
function requireList(rows){
  if(!Array.isArray(rows))throw new ReadError('The service returned an incomplete response.')
  return rows
}
async function timeline(read,platform,name,limit){
  if(platform==='mastodon'){
    const account=await read(platform,'accounts/lookup',{acct:name})
    if(!numericId(account?.id)||!same(account.acct,name)||account.suspended||account.limited)
      throw new ReadError('This public profile was unavailable.',false)
    const page=await read(platform,'accounts/'+account.id+'/statuses',{exclude_reblogs:true,exclude_replies:true,limit})
    return requireList(page).filter(p=>p?.account?.id===account.id&&same(p.account.acct,name)&&p.in_reply_to_id==null)
      .map(mastodon)
  }
  const page=await read(platform,'getAuthorFeed',{actor:name,filter:'posts_no_replies',includePins:false,limit:Math.max(20,3*limit)})
  return requireList(page?.feed).filter(item=>!item?.reason&&!item?.reply&&!item?.post?.record?.reply&&same(item?.post?.author?.handle,name))
    .map(item=>bluesky(item.post))
}
async function thread(read,platform,root){
  if(platform==='mastodon'){
    const data=await read(platform,'statuses/'+root.id+'/context')
    return requireList(data?.descendants).filter(p=>p?.in_reply_to_id===root.id&&p.account?.id!==root.author)
      .map(mastodon)
  }
  const data=await read(platform,'getPostThread',{uri:root.id,depth:1,parentHeight:0})
  const parent=data?.thread
  if(parent?.post?.uri!==root.id||!bluesky(parent.post))throw new ReadError('This thread was unavailable.',false)
  return requireList(parent.replies).filter(item=>!item?.reason&&item?.post?.record?.reply?.parent?.uri===root.id&&item.post.author?.did!==root.author)
    .map(item=>bluesky(item.post))
}

async function collectProfile(read,platform,name,posts,replies,records){
  const page=await timeline(read,platform,name,posts)
  const seen=new Set()
  let failure
  for(const root of page){
    if(seen.size===posts)break
    if(!root||seen.has(root.id))continue
    seen.add(root.id)
    records.push({...root.record,account:name,source:'public-api'})
    if(!replies||root.record.replies===0||failure)continue
    try{
      const sampled=new Set()
      for(const reply of await thread(read,platform,root)){
        if(sampled.size===replies)break
        if(!reply?.record.summary||sampled.has(reply.id)||reply.id===root.id)continue
        sampled.add(reply.id)
        records.push({...reply.record,kind:'comment',parentUrl:root.record.url,source:'public-api'})
      }
    }catch(err){
      if(!(err instanceof ReadError))throw err
      // Retain the rest of the timeline already on the device.
      failure=new ReadError('Replies incomplete. '+err.message,err.stopService)
    }
  }
  if(failure)throw failure
  if(!seen.size)throw new ReadError('No eligible public originals appeared in the latest results.',false)
}
async function videoTitle(read,url){
  const info=await read('youtube','',{url:url.replace('https://youtube.com/','https://www.youtube.com/'),format:'json'})
  const summary=excerpt(info?.title)
  if(!summary)throw new ReadError('The title was unavailable.',false)
  return {url,summary,source:'shared-link'}
}
export async function collectPublic({accounts=[],videos=[],posts=3,replies=2,place},signal){
  check(signal)
  if(!Number.isInteger(posts)||posts<1||posts>10||!Number.isInteger(replies)||replies<0||replies>5)
    throw Error('Choose 1–10 posts and 0–5 replies per post.')
  if(!Array.isArray(accounts)||!Array.isArray(videos)||accounts.length>5||videos.length>10||
    ![...accounts,...videos].every(s=>typeof s==='string'&&s.length<=2048&&!/[\s,;]/.test(s)))
    throw Error(profileError)
  const sources=parseSources([...accounts,...videos].join('\n'))
  const read=client(signal)
  const groups={bluesky:[],mastodon:[],youtube:sources.videos}
  const warnings=[]
  for(const account of sources.accounts){
    const [platform,name]=account.split(':')
    if(platform==='youtube')warnings.push(name+' needs a saved YouTube feed. Open its XML link in Read accounts, save the file and import it.')
    else groups[platform].push(name)
  }
  // At most one request per service at once. A block stops that service only.
  const results=await Promise.all(Object.entries(groups).map(async([platform,targets])=>{
    const records=[]
    let stopped=false
    for(const [index,name] of targets.entries()){
      check(signal)
      const label=platform==='youtube'?'YouTube video '+(index+1):platform==='mastodon'?'@'+name+'@mastodon.social':name
      if(stopped){warnings.push(label+' was skipped after a service error.');continue}
      try{
        if(platform==='youtube')records.push(await videoTitle(read,name))
        else await collectProfile(read,platform,name,posts,replies,records)
      }catch(err){
        check(signal)
        if(!(err instanceof ReadError))throw err
        warnings.push(label+' — '+err.message)
        stopped=err.stopService
      }
    }
    return records
  }))
  check(signal)
  return {schema:'public-signals/1',accounts:sources.accounts,limits:{posts,replies},collectedAt:new Date().toISOString(),
    coverage:'A sample of public originals and direct replies from other accounts. YouTube video links provide titles only.',
    records:results.flat().map(record=>({...record,place:excerpt(place,160)})),warnings,duplicates:0}
}

const atom='http://www.w3.org/2005/Atom'
const youtube='http://www.youtube.com/xml/schemas/2015'
const media='http://search.yahoo.com/mrss/'
const children=(node,ns,name)=>Array.from(node.children).filter(el=>el.namespaceURI===ns&&el.localName===name)
function scalar(node,ns,name){
  const matches=children(node,ns,name)
  if(matches.length!==1||matches[0].children.length)return ''
  return matches[0].textContent.trim()
}
export function youtubeFeed(text){
  const invalid='Choose a saved YouTube channel feed in XML format.'
  // Reject DTDs, entity declarations and processing instructions before parsing.
  if(/<!\s*(?:DOCTYPE|ENTITY)|<\?(?!xml\s)|\0/i.test(text))throw Error(invalid)
  const doc=new DOMParser().parseFromString(text,'application/xml')
  const root=doc.documentElement
  if(doc.doctype||doc.getElementsByTagNameNS('*','parsererror').length||
    root?.namespaceURI!==atom||root.localName!=='feed')throw Error(invalid)
  // Some feeds omit the UC prefix on the feed itself, but include it on entries.
  const raw=scalar(root,youtube,'channelId')
  const account=raw.length===22?'UC'+raw:raw
  if(!channelId.test(account))throw Error(invalid)
  const entries=children(root,atom,'entry')
  if(entries.length>500)throw Error('Choose a YouTube feed with at most 500 videos.')
  const records=[]
  for(const item of entries){
    const id=scalar(item,youtube,'videoId')
    const title=excerpt(scalar(item,atom,'title'))
    const publishedAt=scalar(item,atom,'published')
    if(!/^[\w-]{11}$/.test(id)||scalar(item,youtube,'channelId')!==account||!title||!publishedAt)continue
    const [group]=children(item,media,'group')
    const description=group?excerpt(scalar(group,media,'description'),500):''
    records.push({url:'https://youtube.com/watch?v='+id,account,summary:title,description,publishedAt,source:'public-feed'})
  }
  if(!records.length)throw Error('This feed has no readable YouTube videos. Check the channel or try video links.')
  return {schema:'public-signals/1',accounts:['youtube:'+account],records,
    coverage:'A saved YouTube channel feed. Titles and publication dates come from the file.',
    warnings:records.length===entries.length?[]:['Some video entries were incomplete or belonged to another channel.']}
}
