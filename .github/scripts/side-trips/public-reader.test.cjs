const { test } = require('node:test')
const assert = require('node:assert/strict')
const { feedLink, parseSources } = require('../../../side-trips/public-reader.js')
const { importSample, normalizeSample, parseAccounts, readPublic, sampleFile } = require('../../../side-trips/signals.js')
const { esc } = require('../../../side-trips/common/ui.js')

const channel='UC'+'a'.repeat(22)
const video='https://youtube.com/watch?v=abcdefghijk'
const channelKey='youtube:'+channel
const blue='bluesky:walk.example'
const mast='mastodon:synthetic_demo'
const date='2026-01-15T00:00:00.000Z'
const blueHost='public.api.bsky.app'
const mastHost='mastodon.social'
const videoHost='www.youtube.com'
function bluePost(key,person='walk'){
  const did='did:plc:'+person
  return {
    author:{did,handle:person+'.example'},uri:'at://'+did+'/app.bsky.feed.post/'+key,
    record:{$type:'app.bsky.feed.post',text:'At the station',createdAt:date},
    likeCount:0,repostCount:3,replyCount:4
  }
}
function status(id,overrides={}){
  return {id,visibility:'public',sensitive:false,spoiler_text:'',reblog:null,in_reply_to_id:null,
    account:{id:'10',acct:'synthetic_demo'},content:'<p>Walk &amp; ride &#x1F68C;</p>',created_at:date,
    favourites_count:0,reblogs_count:1,replies_count:4,...overrides}
}

test('Mixed input deduplicates profiles and titles and keeps videos out of saved account lists',()=>{
  assert.deepEqual(parseSources(['@walk.example','https://bsky.app/profile/walk.example',
    '@synthetic_demo@mastodon.social',channel,'https://www.youtube.com/channel/'+channel,
    'https://youtu.be/abcdefghijk?t=1','https://m.youtube.com/shorts/abcdefghijk?si=ignored',video].join('\n')),
    {accounts:[blue,mast,channelKey],videos:[video]})
  assert.equal(feedLink(channelKey),'https://www.youtube.com/feeds/videos.xml?channel_id='+channel)
  assert.throws(()=>feedLink('youtube:'+channel+'&other=1'))
  assert.throws(()=>parseAccounts(video))
  for(const source of ['https://youtube.com.evil.example/watch?v=abcdefghijk','https://www.youtube.com/@someone',
    'https://person@youtu.be/abcdefghijk',video+'&lc=reply','https://youtu.be/abcdefghijk?v=00000000000',
    'https://bsky.app/profile/walk.example/post/sample','https://mastodon.social/@user/1234','http://youtu.be/abcdefghijk',
    'https://www.youtube.com/feeds/videos.xml?channel_id='+channel, 'https://mastodon.social:1234/@user'])
    assert.throws(()=>parseSources(source))
  assert.throws(()=>parseSources(Array.from({length:11},(_,i)=>'https://youtu.be/'+String(i).padStart(11,'0')).join('\n')))
})

test('Only explicit, bounded reads contact fixed endpoints, without account cookies, place, redirect or tracking data',async t=>{
  const requests=[]
  const busy=new Set()
  let peak=0
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const {hostname,pathname,searchParams}=new URL(url)
    requests.push({url,hostname,pathname,searchParams,options})
    assert.ok(!busy.has(hostname))
    busy.add(hostname)
    peak=Math.max(peak,busy.size)
    await new Promise(resolve=>setImmediate(resolve))
    busy.delete(hostname)
    if(hostname===blueHost)return Response.json({feed:[{post:bluePost('post')}]})
    if(hostname===mastHost&&pathname.endsWith('lookup'))return Response.json({id:'10',acct:'synthetic_demo'})
    if(hostname===mastHost)return Response.json([status('1')])
    if(hostname===videoHost)return Response.json({title:'<img src=x> A walk',html:'<iframe>',author_url:'https://invalid.example/'})
    throw Error('Unexpected host')
  })
  const input=parseSources([blue,mast,channel,'https://youtu.be/abcdefghijk?si=private'].join('\n'))
  assert.equal(requests.length,0)
  for(const invalid of [{posts:0},{posts:11},{replies:-1},{replies:6},{posts:'2'},{accounts:['https://unknown.example']},
    {accounts:[mast+' '+blue]},{videos:['https://user:password@youtu.be/abcdefghijk']}])
    await assert.rejects(readPublic({...input,...invalid}))
  assert.equal(requests.length,0)
  const sample=await readPublic({...input,place:'City only on device',posts:1,replies:0})
  assert.equal(requests.length,4)
  assert.equal(peak,3)
  assert.equal(sample.records.length,3)
  assert.deepEqual(sample.meta.accounts,[blue,mast,channelKey])
  assert.ok(sample.live)
  assert.match(sample.warnings[0],/XML/)
  for(const {url,options,hostname,pathname,searchParams} of requests){
    assert.ok([blueHost,mastHost,videoHost].includes(hostname))
    assert.ok(url.startsWith('https://'))
    assert.doesNotMatch(url,/City|private|feeds|channel_id/)
    assert.equal(options.method,'GET')
    assert.equal(options.mode,'cors')
    assert.equal(options.credentials,'omit')
    assert.equal(options.redirect,'error')
    assert.equal(options.referrerPolicy,'no-referrer')
    assert.equal(options.cache,'no-store')
    assert.deepEqual(options.headers,{Accept:'application/json'})
    assert.ok(options.signal instanceof AbortSignal)
    assert.equal(options.body,undefined)
    if(hostname===videoHost){
      assert.equal(pathname,'/oembed')
      assert.equal(searchParams.get('url'),'https://www.youtube.com/watch?v=abcdefghijk')
      assert.equal(searchParams.get('format'),'json')
    }
    if(hostname===blueHost){
      assert.equal(pathname,'/xrpc/app.bsky.feed.getAuthorFeed')
      assert.equal(searchParams.get('filter'),'posts_no_replies')
      assert.equal(searchParams.get('actor'),'walk.example')
    }
  }
  const item=sample.records.find(r=>r.platform==='youtube')
  assert.equal(item.url,video)
  assert.equal(item.source,'shared-link')
  assert.equal(item.publishedAt,'')
  assert.equal(item.likes,null)
  assert.equal(esc(item.summary),'&lt;img src=x&gt; A walk')
  assert.ok(!JSON.stringify(item).includes('iframe'))
  assert.deepEqual(normalizeSample(sampleFile(sample)).records,sample.records)
})

test('Bluesky requires own originals and direct replies by others, excludes labels, reposts and nested replies',async t=>{
  const root=bluePost('root')
  const reply=(person,key,parent=root.uri)=>{
    const post=bluePost(key,person)
    post.record.reply={parent:{uri:parent}}
    return {post}
  }
  const feed=[{post:bluePost('repost'),reason:{}},{post:bluePost('other','other')},reply('walk','followup'),
    {post:{...bluePost('warning'),labels:[{val:'porn'}]}},
    {post:{...root,author:{...root.author,labels:[{val:'!no-unauthenticated'}]}}},
    {post:{...root,record:{...root.record,labels:{values:[{val:'graphic-media'}]}}}},
    {post:{...root,author:{...root.author,did:'did:plc:wrong'}}},
    {post:root},{post:root},{post:bluePost('past-limit')}]
  const replies=[reply('walk','self'),reply('other','nested','other-parent'),
    {post:{...reply('other','hidden').post,labels:[{val:'!hide'}]}},
    reply('other','direct'),reply('other','direct'),reply('next','second'),reply('other','past-limit')]
  const mock=t.mock.method(globalThis,'fetch',async url=>Response.json(url.includes('getAuthorFeed')?{feed}:{thread:{post:root,replies}}))
  const result=await readPublic({accounts:[blue],posts:1,replies:2})
  assert.deepEqual(result.warnings,[])
  assert.equal(mock.mock.calls.length,2)
  const query=new URL(mock.mock.calls[1].arguments[0])
  assert.equal(query.searchParams.get('uri'),root.uri)
  assert.equal(query.searchParams.get('depth'),'1')
  assert.equal(query.searchParams.get('parentHeight'),'0')
  const [post,a,b]=result.records
  assert.deepEqual(result.records.map(r=>r.url.split('/').at(-1)),['root','direct','second'])
  assert.equal(a.parentUrl,post.url)
  assert.equal(b.kind,'comment')
  assert.equal(a.account,undefined)
  assert.deepEqual([post.likes,post.reposts,post.shares,post.boosts,post.replies],[0,3,null,null,4])
  assert.equal(post.fullDate,date)
})

test('Mastodon checks local identity, visibility, sensitivity, boosts and direct reply parentage',async t=>{
  const invalid=[{reblog:{}},{visibility:'unlisted'},{visibility:'private'},{sensitive:true},{sensitive:undefined},
    {spoiler_text:'Warning'},{account:{id:'11',acct:'synthetic_demo'}},{in_reply_to_id:'22'}]
  const other={id:'12',acct:'friend@remote.example'}
  const reply={in_reply_to_id:'100',account:other}
  const posts=[...invalid.map((x,i)=>status(String(i),x)),status('100'),status('101',{replies_count:0,favourites_count:null,reblogs_count:-1})]
  const descendants=[status('200',{...reply,sensitive:true}),status('201',{...reply,visibility:'direct'}),
    status('202',{...reply,in_reply_to_id:'200'}),status('203',{in_reply_to_id:'100'}),
    status('204',{...reply,content:'&lt;script&gt;<img src="https://invalid.example/">'}),status('205',reply)]
  const mock=t.mock.method(globalThis,'fetch',async url=>{
    if(url.includes('lookup'))return Response.json({id:'10',acct:'synthetic_demo'})
    if(url.includes('context'))return Response.json({descendants})
    return Response.json(posts)
  })
  const result=await readPublic({accounts:[mast],posts:2,replies:1})
  assert.deepEqual(result.warnings,[])
  assert.equal(mock.mock.calls.length,3)
  assert.match(mock.mock.calls[1].arguments[0],/accounts\/10\/statuses\?exclude_reblogs=true&exclude_replies=true&limit=2/)
  assert.match(mock.mock.calls[2].arguments[0],/statuses\/100\/context$/)
  assert.deepEqual(result.records.map(r=>r.url.split('/').at(-1)),['100','204','101'])
  const [post,comment,last]=result.records
  assert.equal(post.summary,'Walk & ride 🚌')
  assert.equal(comment.parentUrl,post.url)
  assert.equal(comment.url,'https://mastodon.social/@friend@remote.example/204')
  assert.equal(esc(comment.summary),'&lt;script&gt;')
  assert.deepEqual([post.likes,post.boosts,post.reposts,post.shares],[0,1,null,null])
  assert.deepEqual([last.likes,last.boosts,last.replies],[null,null,0])
})

test('A block stops the affected service, preserving other services and already-loaded originals',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async url=>{
    if(url.includes('getAuthorFeed'))return Response.json({feed:[{post:bluePost('one')},{post:bluePost('two')}]})
    if(url.includes('getPostThread'))return new Response(null,{status:429})
    return Response.json({title:'A walk'})
  })
  const sample=await readPublic({accounts:[blue,'bluesky:next.example'],videos:[video],posts:2,replies:1})
  assert.equal(mock.mock.calls.length,3)
  assert.deepEqual(sample.records.map(r=>r.platform),['bluesky','bluesky','youtube'])
  assert.match(sample.warnings[0],/Replies incomplete.*limiting/)
  assert.match(sample.warnings[1],/skipped/)
  mock.mock.mockImplementation(async()=>new Response(null,{status:403}))
  const refused=await readPublic({videos:[video]})
  assert.deepEqual(refused.records,[])
  assert.match(refused.warnings[0],/blocked/)
})

test('Missing titles can be skipped individually and channel feeds are always user-opened links',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async url=>url.includes('abcdefghijk')?new Response(null,{status:404}):Response.json({title:'Next'}))
  const channelOnly=await readPublic({accounts:[channelKey]})
  assert.equal(mock.mock.calls.length,0)
  assert.match(channelOnly.warnings[0],/XML/)
  const sample=await readPublic({videos:[video,'https://youtu.be/00000000000']})
  assert.equal(mock.mock.calls.length,2)
  assert.equal(sample.records[0].summary,'Next')
  assert.match(sample.warnings[0],/video 1.*unavailable/)
})

test('Malformed and oversized responses fail closed and remote identifiers cannot change request paths',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({id:'../../other',acct:'synthetic_demo'}))
  const wrong=await readPublic({accounts:[mast]})
  assert.equal(mock.mock.calls.length,1)
  assert.equal(wrong.records.length,0)
  assert.match(wrong.warnings[0],/unavailable/)
  for(const [response,reason] of [
    [()=>Response.json({id:'10',acct:'different'}),/unavailable/],
    [()=>Response.json({id:'10',acct:'synthetic_demo',limited:true}),/unavailable/],
    [()=>new Response('<html>service message</html>'),/public post data/],
    [()=>new Response('invalid',{headers:{'Content-Type':'application/json'}}),/Could not read/],
    [()=>Response.json({},{headers:{'content-length':String(2*1024*1024+1)}}),/too large/],
    [()=>Response.json({text:'日'.repeat(710000)}),/too large/],
    [()=>{throw Error('Untrusted service message')},/Could not read/]
  ]){
    mock.mock.mockImplementation(response)
    const sample=await readPublic({accounts:[mast]})
    assert.equal(sample.records.length,0)
    assert.match(sample.warnings[0],reason)
    assert.doesNotMatch(sample.warnings[0],/service message/)
  }
})

test('Download budget applies across requests and stops before starting more',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({title:'A title',discarded:'a'.repeat(1800000)}))
  const result=await readPublic({videos:Array.from({length:10},(_,i)=>'https://youtu.be/'+String(i).padStart(11,'0'))})
  assert.equal(mock.mock.calls.length,5)
  assert.equal(result.records.length,4)
  assert.match(result.warnings[0],/too large/)
  assert.match(result.warnings.at(-1),/skipped/)
})

test('Cancellation propagates before and during reads and individual timeouts appear as missing coverage',async t=>{
  const controller=new AbortController()
  const mock=t.mock.method(globalThis,'fetch',async(_,options)=>new Promise((_,reject)=>{
    options.signal.addEventListener('abort',()=>reject(options.signal.reason),{once:true})
  }))
  const input={accounts:[blue,mast],videos:[video]}
  const reading=readPublic(input,controller.signal)
  controller.abort()
  await assert.rejects(reading,{name:'AbortError'})
  await assert.rejects(readPublic(input,controller.signal),{name:'AbortError'})
  assert.equal(mock.mock.calls.length,3)
  assert.ok(mock.mock.calls.every(c=>c.arguments[1].signal.aborted))
  const timeouts=[]
  t.mock.method(globalThis,'setTimeout',(fn,ms)=>{timeouts.push(ms);queueMicrotask(fn)})
  const sample=await readPublic({accounts:[mast]})
  assert.deepEqual(timeouts,[8000])
  assert.match(sample.warnings[0],/timed out/)
})

test('Local JSON import preserves the existing sample format and rejects bad UTF-8, oversized files and XML declarations with entities',async t=>{
  const mock=t.mock.method(globalThis,'fetch',()=>{throw Error('Network not allowed')})
  const sample=await importSample(new Blob([JSON.stringify({schema:'public-signals/1',records:[video]})]))
  assert.equal(sample.live,false)
  assert.equal(sample.records[0].url,video)
  assert.equal((await importSample(new Blob([JSON.stringify([video])]))).records.length,1)
  await assert.rejects(importSample({size:4*1024*1024+1}),/4 MB/)
  await assert.rejects(importSample(new Blob([new Uint8Array([0xff,0xff])])),/UTF-8/)
  await assert.rejects(importSample(new Blob(['{not JSON}'])),/JSON/)
  for(const xml of ['<!DOCTYPE feed SYSTEM "https://invalid.example/file"><feed/>',
    '<!EnTiTy test SYSTEM "file:///test"><feed/>','<?xml-stylesheet href="https://invalid.example/styled"?>',
    '<?xml version="1.0"?><!DOCTYPE feed [<!ENTITY a "abc">]><feed>&a;</feed>'])
    await assert.rejects(importSample(new Blob([xml])),/channel feed/)
  assert.equal(mock.mock.calls.length,0)
})

test('XML extraction accepts YouTube’s short feed ID, checks full entry IDs, and only keeps scalar text and reconstructed links',async t=>{
  const request=t.mock.method(globalThis,'fetch',()=>{throw Error('Network not allowed')})
  // Node has no native DOMParser. Supply the document shape returned for an Atom feed.
  const atom='http://www.w3.org/2005/Atom'
  const yt='http://www.youtube.com/xml/schemas/2015'
  const media='http://search.yahoo.com/mrss/'
  const el=(namespaceURI,localName,textContent='',children=[])=>({namespaceURI,localName,textContent,children})
  const entry=(account,id='abcdefghijk')=>el(atom,'entry','',[
    el(yt,'channelId',account),el(yt,'videoId',id),el(atom,'title','A winter walk'),
    el(atom,'published',date),el(atom,'link','https://invalid.example/'),
    el(media,'group','',[el(media,'description','日'.repeat(600)),el(media,'statistics','42')])
  ])
  const header=el(yt,'channelId',channel.slice(2))
  const doc={documentElement:el(atom,'feed','',[header,entry(channel),entry('UC'+'b'.repeat(22)),entry(channel,'bad/path')]),
    getElementsByTagNameNS:()=>[]}
  const prior=Object.getOwnPropertyDescriptor(globalThis,'DOMParser')
  t.after(()=>{if(prior)Object.defineProperty(globalThis,'DOMParser',prior);else delete globalThis.DOMParser})
  globalThis.DOMParser=class {
    parseFromString(text,mime){
      assert.equal(text,'<feed/>')
      assert.equal(mime,'application/xml')
      return doc
    }
  }
  const file=new Blob(['<feed/>'])
  const sample=await importSample(file)
  assert.deepEqual(sample.meta.accounts,[channelKey])
  assert.equal(sample.live,false)
  assert.equal(sample.records.length,1)
  assert.equal(sample.records[0].source,'public-feed')
  assert.equal(sample.records[0].url,video)
  assert.equal(sample.records[0].likes,null)
  assert.equal(sample.records[0].fullDate,date)
  assert.equal(sample.records[0].description.length,500)
  assert.match(sample.warnings[0],/incomplete/)
  header.textContent=channel
  assert.deepEqual((await importSample(file)).records,sample.records)
  assert.deepEqual(normalizeSample(sampleFile(sample)).records,sample.records)
  doc.documentElement.namespaceURI='https://invalid.example'
  await assert.rejects(importSample(file),/channel feed/)
  doc.documentElement.namespaceURI=atom
  doc.getElementsByTagNameNS=()=>[{}]
  await assert.rejects(importSample(file),/channel feed/)
  assert.equal(request.mock.calls.length,0)
})
