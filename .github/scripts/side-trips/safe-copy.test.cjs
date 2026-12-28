const test = require('node:test')
const assert = require('node:assert/strict')
const {cities,readState} = require('../../../side-trips/model.js')
const {schedule} = require('../../../side-trips/route.js')
const {backupText,loadBackup,validateBackup,dayCopy,inventory,planSignature,restoreState} = require('../../../side-trips/safe-copy.js')
const {makePocket,calendar} = require('../../../side-trips/pocket.js')
const {notebook} = require('../../../side-trips/notebook.js')
function example(){
  return readState({
    city:'sapporo',day:1,done:['sapporo/zoo','sapporo/odori'],
    plans:{sapporo:{
      custom:[{name:'Tea',id:'pin-abc',local:'お茶',point:[43.058,141.345],mins:20}],
      notes:{shrine:'PRIVATE TEXT',odori:'OTHER DAY PRIVATE'},date:'2026-12-30',saved:['zoo','pin-abc'],
      days:[null,{ids:['shrine','pin-abc','zoo'],start:'10:45',pace:'easy',lengths:{zoo:35}}]
    }},
    accounts:{sapporo:['bluesky:fiction.test']},
    reports:[{city:'sapporo',id:'note-123',stops:['shrine'],url:'https://www.youtube.com/watch?v=aaaaaaaaaaa',summary:'PRIVATE REPORT',likes:0,observed:'2026-10-25'}]
  })
}
test('A private file reopens with routes, dates, pins, notes, sources, visits, unknowns and zeros intact',async()=>{
  const state=example()
  const saved=backupText(state)
  assert.deepEqual((await loadBackup(new Blob([saved]))).state,state)
  assert.deepEqual(inventory(state),{visits:2,pins:1,saved:2,notes:2,reports:1,accounts:1,dates:1})
  const doc=JSON.parse(saved)
  doc.state=Object.fromEntries(Object.entries(doc.state).reverse())
  assert.deepEqual(validateBackup(doc),state)
})
test('Refuse a lossy replacement even when one field in an otherwise good file is invalid',()=>{
  for(const mutate of [
    d=>d.schema='public-signals/1',d=>d.state.plans.sapporo.custom[0].point[1]=0,
    d=>d.state.done.push('bad'),d=>d.state.reports[0].likes=-1,d=>d.state.plans.sapporo.days[1].ids.push('no'),
    d=>d.state.accounts.sapporo=['https://example.test/profile'],d=>d.state.plans.kobe.days[1].start='23:45',
    d=>d.state.plans.sapporo.date='2026-02-30',d=>d.state.plans.sapporo.notes.weird='unknown',
    d=>d.state.plans.sapporo.days[1].ids.pop(),d=>d.state.reports[0].url='javascript:alert(1)',
    d=>d.state.reports[0].stops=['missing'],d=>d.state.plans.cebu.extra='unknown',d=>Object.defineProperty(d.state,'__proto__',{value:{x:true},enumerable:true})
  ]){
    const doc=JSON.parse(backupText(example()))
    mutate(doc)
    assert.throws(()=>validateBackup(doc))
  }
  assert.equal({}.x,undefined)
})
test('Bound file reads and reject malformed JSON and invalid UTF-8',async()=>{
  await assert.rejects(loadBackup({size:6291457,arrayBuffer(){assert.fail()}}),/6 MB/)
  for(const data of ['{',new Uint8Array([255,125])])await assert.rejects(loadBackup(new Blob([data])),/JSON/)
})
test('Default handout excludes private observations, other days, account lists, checkmarks and notes',async()=>{
  const state=example()
  const view=()=>({...schedule(cities[0],state.plans.sapporo,1),done:['zoo','odori']})
  const notes=notebook({view,dayIndex:()=>1,customReports:()=>state.reports})
  const shared=dayCopy(view(),notes.selected())
  assert.doesNotMatch(JSON.stringify(shared),/PRIVATE|fiction.test/)
  assert.equal(shared.date,'2026-12-31')
  assert.deepEqual(shared.done,[])
  assert.match(shared.alerts.join(' '),/zoo and Rokkatei/)
  assert.doesNotMatch(await makePocket(shared),/PRIVATE|fiction.test|>Visited</)
  assert.doesNotMatch(calendar(shared),/PRIVATE|fiction.test/)
  const personal=dayCopy(view(),notes.selected(),true)
  assert.deepEqual(personal.done,['zoo'])
  const doc=await makePocket(personal)
  assert.match(doc,/PRIVATE TEXT/)
  assert.match(doc,/PRIVATE REPORT/)
  assert.doesNotMatch(doc,/fiction.test|OTHER DAY/)
})
test('A failed write rolls back the whole restore and undo remains valid across day changes only',()=>{
  const st=example(),old=structuredClone(st),fresh=readState()
  assert.throws(()=>restoreState(st,fresh,()=>false),/original plans/)
  assert.deepEqual(st,old)
  const undo=restoreState(st,fresh,()=>true)
  assert.deepEqual(st,fresh)
  st.day=1
  assert.equal(planSignature(st),undo.expected)
  st.plans.sapporo.notes.odori='changed'
  assert.notEqual(planSignature(st),undo.expected)
  restoreState(st,undo.before,()=>true)
  assert.deepEqual(st,old)
})

test('A second export cannot unlock private notes during guide generation',async t=>{
  const {createCopies}=require('../../../side-trips/take.js')
  const state=example()
  let click
  const privacy={checked:true,disabled:false}
  const elements={'#sheet':{open:true},'#copy-error':{focus(){}},'#copy-private':privacy}
  global.document={querySelector:key=>elements[key],addEventListener(key,fn){click=fn}}
  t.after(()=>delete global.document)
  const map=Promise.withResolvers()
  t.mock.method(global,'fetch',()=>map.promise)
  createCopies({view:()=>({...schedule(cities[0],state.plans.sapporo,1),done:[]}),notes:{selected:()=>[]}})
  const run=key=>click({target:{closest:()=>({dataset:{do:key},isConnected:true})}})
  const guide=run('save-day')
  assert.equal(privacy.disabled,true)
  await run('calendar-day')
  assert.equal(privacy.disabled,true)
  map.resolve({ok:false})
  await guide
  assert.equal(privacy.disabled,false)
})
