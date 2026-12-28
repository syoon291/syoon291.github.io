const here = require('node:url').pathToFileURL(__filename)
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFile } = require('node:fs/promises')
const { calendar, makePocket } = require('../../../side-trips/pocket.js')
const { cities, endTime, photo, stopsFor } = require('../../../side-trips/model.js')
const { evidence } = require('../../../side-trips/evidence.js')
const { esc } = require('../../../side-trips/common/ui.js')

function plan(city=cities[0],index=0){
  return {city,day:city.days[index],index,date:'2028-02-29',stops:stopsFor(city,index)}
}
const custom={id:'new',name:'A place',time:'00:15',mins:35,point:[12.34,56.78]}
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const unfold=data=>data.replace(/\r\n /g,'')
const line=(data,key)=>unfold(data).split('\r\n').find(s=>s.startsWith(key+':'))

test('The saved day needs no network and uses only the original bundled JPEG bytes',async t=>{
  const requests=[]
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    requests.push([url.href,options])
    return new Response(await readFile(url))
  })
  const args=plan(),{stops}=args
  const result=await makePocket({...args,reports:evidence,done:['odori'],mapImage:png,alerts:['Check the weather.']})
  assert.ok(result.startsWith('<!doctype html>'))
  assert.ok(result.includes('charset="utf-8"')&&result.includes('datetime="2028-02-29"'))
  assert.ok(result.includes("default-src 'none'")&&result.includes('img-src data:'))
  assert.ok(!/<script|<iframe|<object|<link|@import|url\(|\son\w+=/i.test(result))
  assert.ok(result.includes('@media print')&&result.includes('Visited')&&result.includes('Check the weather.'))
  const images=[...result.matchAll(/<img src="([^"]+)"/g)].map(m=>m[1])
  assert.equal(images.shift(),png)
  assert.ok(result.includes('OpenStreetMap contributors')&&result.includes('ODbL 1.0'))
  const expected=stops.map(s=>photo(s.photo)).filter(Boolean)
  assert.equal(requests.length,expected.length)
  assert.equal(images.length,expected.length)
  for(const [i,p] of expected.entries()){
    const path=new URL('../../../side-trips/'+p.src,here)
    assert.equal(requests[i][0],path.href)
    assert.equal(requests[i][1].mode,'same-origin')
    assert.equal(requests[i][1].redirect,'error')
    assert.ok(images[i]==='data:image/jpeg;base64,'+(await readFile(path)).toString('base64'))
    for(const label of [p.author,p.title,p.license,p.url,p.licenseUrl])assert.ok(result.includes(esc(label)),label)
  }
  assert.ok(result.includes('https://www.google.com/maps/dir/'))
  for(const s of stops){
    for(const label of [s.name,s.local,s.tip,s.time,endTime(s),...s.say,...s.source,s.point.join(', ')])
      assert.ok(result.includes(esc(label)),label)
  }
  assert.ok(result.includes('href="#stop-3"')&&result.includes('id="stop-3"'))
  assert.ok(result.includes('Unverified lead'))
  assert.ok(!result.includes('· YouTube description')&&!result.includes('notes.tiktok.com/%40'))
  for(const r of evidence)assert.equal(result.includes(esc(r.summary)),r.city===args.city.id&&r.stops.some(id=>args.day.stops.includes(id)),r.id)
})

test('Custom names, notes, phrases and field reports are text, never markup or account records',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected request')})
  const attack='"></title><script>alert(1)</script><a x="'
  const args=plan()
  const stop={...custom,name:attack,address:'Corner & 5th',local:'お茶',note:'A < B\nNext line',
    source:['Read me','javascript:alert(1)'],say:['Tea?',attack,'Ocha?'],photo:'https://example.org/picture.jpg'}
  const report={kind:'comment',city:args.city.id,stops:['new'],source:'Hidden account',dateLabel:attack,
    url:'https://example.org/profile/hidden-account?token=12345',mine:true,summary:'A public tip & a warning.'}
  const result=await makePocket({...args,city:{...args.city,name:attack,lang:attack},day:{title:attack,tip:attack},
    stops:[stop],date:'',reports:[report,{...report,city:'other',summary:'Skip this.'}],alerts:[attack],
    mapImage:png+'" onerror="alert(1)'})
  assert.equal(fetch.mock.callCount(),0)
  assert.ok(result.includes(esc(attack)))
  assert.doesNotMatch(result,/<script|<img|javascript:|onerror=|hidden.account|token=|Skip this|undefined/i)
  assert.match(result,/Corner &amp; 5th/)
  assert.match(result,/A &lt; B\nNext line/)
  assert.match(result,/A public tip &amp; a warning/)
  assert.match(result,/query=12\.34%2C56\.78/)
  assert.doesNotMatch(result,/class="map"|OpenStreetMap|<time datetime=/)
})

test('Unavailable or non-image responses leave complete text and no broken images',async t=>{
  let count=0
  t.mock.method(globalThis,'fetch',async ()=>{
    count++
    if(count===1)throw Error('offline')
    return count===2?new Response('missing',{status:404}):new Response('<h1>Sign in</h1>')
  })
  const result=await makePocket({...plan(),mapImage:'data:image/svg+xml;base64,PHN2Zy8+'})
  assert.doesNotMatch(result,/<img|<h1>Sign in|Wikimedia Commons/)
  assert.match(result,/Photo unavailable/)
  assert.match(result,/Soup Curry GARAKU/)
  const simple=await makePocket({...plan(),stops:[custom]})
  assert.doesNotMatch(simple,/undefined|class="phrase"|id="notes"|Photo unavailable/)
})

test('An edited route uses its own tip, pin order and walking links even on a long day',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(url)))
  const base=plan()
  const stops=Array.from({length:6},(_,i)=>({...custom,id:'place-'+i,name:'Place '+i,time:'0'+i+':00',
    point:[43.01,141.3+i/100],photo:i===0||i===4?'odori':i===1?'meriken':null}))
  const result=await makePocket({...base,stops,mapImage:'data:image/png;base64,iVBORw0KGgoA'})
  assert.equal(fetch.mock.callCount(),1)
  assert.equal((result.match(/data:image\/jpeg/g)||[]).length,1)
  assert.ok(!result.includes('data:image/png')&&!result.includes(esc(base.day.tip)))
  assert.ok(result.includes('Walk 1–5 in Google Maps')&&result.includes('Walk 5–6 in Google Maps'))
  assert.ok(result.indexOf('Place 0')<result.indexOf('Place 5'))
  const revised=await makePocket({...base,stops:[custom],day:{...base.day,tip:'Take the north exit.'}})
  assert.match(revised,/Take the north exit\./)
})

test('Both formats reject invalid schedules, dates and locations before reading files',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected request')})
  const base=plan()
  for(const invalid of [
    ...['2027-02-29','2028-11-31','2028-13-01','0000-01-01','2028-2-9','2028-01-01T08:00:00Z'].map(date=>({date})),
    ...[{time:'09:60'},{time:'9:30'},{time:'25:00'},{time:'23:25'},{time:'23:50'}, {mins:0},{mins:-1},{mins:2.5},
      {mins:'30'},{point:[90,181]},{point:[NaN,0]},{point:[0,0,'x']}].map(overrides=>({stops:[{...custom,...overrides}]})),
    {index:-1},{stops:[]},{city:{...base.city,zone:'UTC'}},{stops:[custom,custom]},
    {stops:[custom,{...custom,id:'two',time:'00:20'}]}
  ]){
    const args={...base,...invalid}
    assert.throws(()=>calendar(args),RangeError)
    await assert.rejects(makePocket(args),RangeError)
  }
  assert.throws(()=>calendar({...base,date:''}),/date/)
  assert.equal(fetch.mock.callCount(),0)
})

test('Each destination’s wall clock converts to UTC, including a previous-year event',()=>{
  for(const city of cities){
    const data=calendar({...plan(city),date:'2028-01-01',stops:[custom]})
    const hour={'Asia/Tokyo':'15','Asia/Bangkok':'17','Asia/Manila':'16'}[city.zone]
    assert.equal(line(data,'DTSTART'),'DTSTART:20271231T'+hour+'1500Z')
    assert.equal(line(data,'DTEND'),'DTEND:20271231T'+hour+'5000Z')
    assert.equal(line(data,'X-WR-TIMEZONE'),'X-WR-TIMEZONE:'+city.zone)
    assert.match(line(data,'DTSTAMP'),/^DTSTAMP:\d{8}T\d{6}Z$/)
    for(const index of city.days.keys()){
      const args=plan(city,index)
      const ics=calendar(args)
      assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')&&ics.endsWith('END:VCALENDAR\r\n'))
      assert.equal((ics.match(/BEGIN:VEVENT/g)||[]).length,args.stops.length)
      assert.equal((ics.match(/END:VEVENT/g)||[]).length,args.stops.length)
      assert.equal(new Set(unfold(ics).match(/^UID:.+/gm)).size,args.stops.length)
      for(const stop of args.stops)assert.ok(unfold(ics).includes(stop.say[1]))
    }
  }
})

test('Calendar updates retain event identity and escape lines before folding at 75 UTF-8 octets',()=>{
  const words='日本語 ภาษาไทย 🗺️ Café '.repeat(12)
  const stop={...custom,name:'A, B; C\\D\r\nEND:VEVENT\nBEGIN:VALARM',address:'1, Some Street',note:words}
  const args={...plan(),stops:[stop],alerts:['Check opening hours.']}
  const data=calendar(args)
  assert.doesNotMatch(data.replaceAll('\r\n',''),/[\r\n]/)
  for(const physical of data.split('\r\n'))assert.ok(Buffer.byteLength(physical)<=75,physical)
  assert.ok(unfold(data).includes(words))
  assert.equal(line(data,'SUMMARY'),'SUMMARY:A\\, B\\; C\\\\D\\nEND:VEVENT\\nBEGIN:VALARM')
  assert.match(line(data,'DESCRIPTION'),/Check opening hours\./)
  assert.equal((data.match(/\r\nEND:VEVENT\r\n/g)||[]).length,1)
  assert.doesNotMatch(data,/\r\nBEGIN:VALARM/)
  assert.equal(line(data,'GEO'),'GEO:12.3400000;56.7800000')
  const uid=overrides=>line(calendar({...args,...overrides}),'UID')
  assert.equal(uid({}),uid({stops:[{...stop,name:'Updated',time:'10:25'}]}))
  assert.notEqual(uid({}),uid({date:'2028-03-01'}))
  assert.notEqual(uid({}),uid({stops:[{...stop,id:'another'}]}))
})
