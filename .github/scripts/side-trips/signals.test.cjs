const { test } = require('node:test')
const assert = require('node:assert/strict')
const { normalizeSample, normalizeSignal, matches, validDay, makeReport, addToReports, parseAccounts } = require('../../../side-trips/signals.js')
const { cities,readState } = require('../../../side-trips/model.js')
const video='https://youtube.com/watch?v=abcdefghijkl'.slice(0,-1)
const parent={url:video,summary:'Winter in Sapporo',likes:3,shares:0,publishedAt:'2026-12-14T12:23:45Z'}
const answer={kind:'comment',url:video+'&lc=Testing123',parentUrl:video,summary:'Get a ticket for curry',likes:0}
test('Profiles accept supported URLs, drop tracking, exclude credentials and bound multiple accounts',()=>{
  const sample='youtube:UC'+'a'.repeat(22)
  assert.deepEqual(parseAccounts('https://www.youtube.com/channel/'+sample.slice(8)+'?tracking=tag\n'+sample),[sample])
  assert.deepEqual(parseAccounts('https://bsky.app/profile/Travel.Example, @example@mastodon.social, example.bsky.social'),['bluesky:travel.example','mastodon:example','bluesky:example.bsky.social'])
  for(const p of ['','https://tiktok.com/@example','youtube:@fake','https://fake@mastodon.social/@sample','--flag','bluesky:foo..example','mastodon:'+'a'.repeat(31),'mastodon:a mastodon:b mastodon:c mastodon:d mastodon:e mastodon:f'])assert.throws(()=>parseAccounts(p))
})
test('Imported posts and replies keep different counts, date and canonical links',()=>{
  const sample=normalizeSample({schema:'public-signals/1',records:[parent,answer,'https://youtu.be/abcdefghijk?si=ignored','http://example.com/fake']})
  assert.equal(sample.records.length,2)
  assert.equal(sample.records[0].likes,3)
  assert.equal(sample.records[0].shares,0)
  assert.equal(sample.records[1].likes,0)
  assert.equal(sample.records[1].shares,null)
  assert.equal(sample.records[0].publishedAt,'2026-12-14')
  assert.equal(sample.records[1].url,video.replace('?v=','?lc=Testing123&v='))
  assert.equal(sample.records[1].parentUrl,video)
  assert.ok(sample.warnings.length>=2)
  assert.deepEqual(matches(sample.records,'SAPPORO curry','comment'),sample.records.slice(1))
  assert.deepEqual(matches(sample.records,'kobe'),[])
})
test('Every manual service rejects tracking and keeps only the intended post',()=>{
  for(const [link,expected] of [['notes.tiktok.com/%40abc/123','notes.tiktok.com/@abc/123'],['twitter.com/abc/status/123','x.com/abc/status/123'],['www.instagram.com/reel/AA','instagram.com/reel/AA'],['m.facebook.com/share/r/ABC','m.facebook.com/share/r/ABC'],['www.tiktok.com/@abc/video/123','tiktok.com/@abc/video/123']]){
    assert.equal(normalizeSignal('https://'+link+'?utm_source=foo#frag').url,'https://'+expected)
  }
})
test('Imported records cannot impersonate another origin, mismatch parents or forge dates and counts',()=>{
  for(const data of [{url:'javascript:void(0)'},{url:'https://www.youtube.com/account'},{url:video,platform:'x'},{...parent,shares:-1},{...parent,replies:3.5},{...parent,likes:false},
    {...answer,parentUrl:null},{...answer,parentUrl:'https://www.youtube.com/watch?v=12345678901'},
    {...parent,publishedAt:'2026-02-31'}, {...parent,publishedAt:12},{...parent,publishedAt:'2026-02-02 12:00'}])assert.throws(()=>normalizeSignal(data))
  for(const value of [null,false,{records:null},Array(501).fill(video),{schema:'other',records:[]}])assert.throws(()=>normalizeSample(value))
  assert.equal(validDay('2026-02-29'),false)
  assert.equal(validDay('2028-02-29'),true)
})
test('Owner notes stay separate by city, reject duplicates and recover from malformed storage',()=>{
  const r=makeReport(answer,cities[0],'odori','n1','2026-12-14')
  assert.equal(r.likes,0)
  assert.throws(()=>makeReport(answer,cities[0],'nosuchstop','n2','2026-12-14'))
  assert.throws(()=>makeReport(parent,cities[0],'tv','n1','2026-12-13'))
  assert.throws(()=>addToReports([r],{...r,id:'n2'}))
  const list=addToReports([r],{...r,summary:'New note'})
  assert.equal(list.length,1)
  const good={...r,city:'cebu',stops:['fort'],id:'n2'}
  const restored=readState({reports:[...list,{},null,r,{...r,stops:[],id:'n3'},good],accounts:{sapporo:['mastodon:example'],cebu:['bad']}})
  assert.equal(restored.reports.length,2)
  assert.equal(restored.reports[0].summary,'New note')
  assert.deepEqual(restored.accounts,{sapporo:['mastodon:example']})
})
