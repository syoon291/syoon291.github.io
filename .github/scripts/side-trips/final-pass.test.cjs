const test = require('node:test')
const assert = require('node:assert/strict')
const { cities,readState } = require('../../../side-trips/model.js')
const { backupText,restoreState,validateBackup } = require('../../../side-trips/safe-copy.js')
const { pinRemoval } = require('../../../side-trips/route.js')
const { openPlan,writePlan,storeKey } = require('../../../side-trips/session.js')
const pin='pin-sample'
function fixture(){
  const state=readState()
  state.plans.sapporo.custom=[{id:pin,name:'Coffee',point:[43.06,141.35],mins:15}]
  state.plans.sapporo.saved=[pin,'odori']
  state.plans.sapporo.notes={[pin]:'A table','odori':'Read'}
  for(const day of state.plans.sapporo.days){day.ids.push(pin);day.lengths[pin]=20}
  state.done=['sapporo/'+pin,'sapporo/odori','kobe/tower']
  return readState(state)
}
test('Deleting a pin cleans every referencing day, visit, bookmark, note and duration. Undo restores the exact plan.',()=>{
  const state=fixture(),before=structuredClone(state)
  const data=pinRemoval(state,cities[0],pin)
  assert.deepEqual(data.days,[1,2])
  assert.equal(data.note,true)
  assert.equal(data.visited,true)
  assert.deepEqual(state,before)
  const undo=restoreState(state,data.next,()=>true)
  assert.ok(!backupText(state).includes(pin))
  assert.equal(state.plans.sapporo.notes.odori,'Read')
  assert.deepEqual(state.done,['sapporo/odori','kobe/tower'])
  restoreState(state,undo.before,()=>true)
  assert.deepEqual(state,before)
  assert.deepEqual(validateBackup(JSON.parse(backupText(state))),before)
})
test('No bundled deletion, sole-stop deletion or dangling field notes',()=>{
  const state=fixture()
  assert.throws(()=>pinRemoval(state,cities[0],'odori'))
  assert.throws(()=>pinRemoval(state,cities[1],pin))
  state.reports=[{city:'sapporo',stops:[pin]}]
  const guarded=pinRemoval(state,cities[0],pin)
  assert.equal(guarded.next,undefined)
  assert.match(guarded.issue,/field note/)
  state.reports=[]
  state.plans.sapporo.days[1].ids=[pin]
  assert.match(pinRemoval(state,cities[0],pin).issue,/day 2/)
})
test('A write failure rolls back the deletion',()=>{
  const state=fixture(),before=structuredClone(state)
  assert.throws(()=>restoreState(state,pinRemoval(state,cities[0],pin).next,()=>false))
  assert.deepEqual(state,before)
})
function memory(initial=null){
  let content=initial
  return {getItem:()=>content,setItem:(_,v)=>{content=v}}
}
test('Two tabs preserve the first write and retain a recoverable second draft',()=>{
  const store=memory(),one=openPlan(store),two=openPlan(store)
  one.state.plans.sapporo.notes.odori='First'
  assert.equal(one.save(),true)
  two.state.done.push('sapporo/tv')
  assert.equal(two.save(),false)
  assert.equal(two.issue,'conflict')
  const saved=openPlan(store)
  assert.equal(saved.state.plans.sapporo.notes.odori,'First')
  assert.equal(saved.state.done.length,0)
  assert.deepEqual(validateBackup(JSON.parse(backupText(two.state))).done,['sapporo/tv'])
  assert.equal(two.save(),false)
})
test('Navigation alone does not prevent a second tab from editing',()=>{
  const store=memory(),one=openPlan(store),two=openPlan(store)
  one.state.day=1
  assert.ok(one.save())
  two.state.done.push('sapporo/odori')
  assert.ok(two.save())
  store.setItem(null,null)
  assert.equal(two.check(),'conflict')
  assert.equal(two.save(),false)
})
test('Unreadable storage and a full disk never report a successful save',()=>{
  const bad=memory('{'),broken=openPlan(bad)
  assert.equal(broken.save(),false)
  assert.equal(bad.getItem(),'{')
  const full=openPlan({getItem:()=>null,setItem(){throw Error('quota')}})
  assert.equal(full.save(),false)
  assert.equal(full.issue,'unavailable')
})

test('Navigation in another tab cannot clear a failed write warning before a successful retry',()=>{
  const store=memory(),initial=openPlan(store)
  initial.save()
  let full=true
  const editing=openPlan({getItem:store.getItem,setItem(key,value){
    if(full)throw Error('quota')
    store.setItem(key,value)
  }})
  editing.state.done.push('sapporo/odori')
  assert.equal(editing.save(),false)
  assert.equal(editing.check(),'unavailable')
  initial.state.day=1
  assert.ok(initial.save())
  assert.equal(editing.check(),'unavailable')
  full=false
  assert.ok(editing.save())
  assert.equal(editing.issue,'')
  assert.deepEqual(openPlan(store).state.done,['sapporo/odori'])
})

test('Unreadable plans stay intact until a reviewed replacement of that exact text succeeds',()=>{
  const next=fixture()
  for(const raw of ['{','null','"value"','[]','']){
    const storage=memory(raw),session=openPlan(storage)
    assert.equal(session.issue,'damaged')
    assert.equal(session.damagedText,raw)
    session.state.day=1
    assert.equal(session.save(),false)
    assert.equal(storage.getItem(),raw)
    const prior=structuredClone(session.state)
    assert.throws(()=>restoreState(session.state,next,()=>session.save()))
    assert.deepEqual(session.state,prior)
    const undo=restoreState(session.state,next,()=>session.save({recover:true}))
    assert.deepEqual(undo.before,prior)
    assert.equal(session.damagedText,null)
    assert.equal(session.issue,'')
    assert.deepEqual(openPlan(storage).state,next)
  }
})

test('A stale restore, a denied first read or failed write cannot destroy stored plans',()=>{
  const latest=fixture(),raw=JSON.stringify(latest)
  for(const update of ['{other',null,raw]){
    const storage=memory('{'),session=openPlan(storage)
    storage.setItem(storeKey,update)
    assert.equal(session.save({recover:true}),false)
    assert.equal(session.issue,'conflict')
    assert.equal(storage.getItem(),update)
  }
  let denied=true
  const session=openPlan({
    getItem(){if(denied)throw Error('blocked');return raw},
    setItem(){assert.fail('overwrote an unseen plan')}
  })
  assert.equal(session.issue,'unavailable')
  denied=false
  assert.equal(session.save({recover:true}),false)
  assert.equal(session.issue,'conflict')
  const full=openPlan({getItem:()=>'{',setItem(){throw Error('quota')}})
  assert.equal(full.save({recover:true}),false)
  assert.equal(full.damagedText,'{')
  assert.equal(full.check(),'damaged')
})

test('Parallel writers use one lock and preserve the conflicting draft for backup',async()=>{
  const store=memory(),a=openPlan(store),b=openPlan(store)
  a.state.done.push('sapporo/odori')
  b.state.plans.kobe.notes.tower='A second draft'
  let queue=Promise.resolve(),requests=0
  const broker={locks:{request(key,fn){
    assert.equal(key,storeKey)
    requests++
    queue=queue.then(fn)
    return queue
  }}}
  const result=await Promise.all([writePlan(()=>a.save(),broker),writePlan(()=>b.save(),broker)])
  assert.equal(requests,2)
  assert.deepEqual(result,[true,false])
  assert.deepEqual(openPlan(store).state,a.state)
  assert.equal(b.issue,'conflict')
  assert.match(backupText(b.state),/second draft/)
  assert.equal(await writePlan(()=>b.save(),{}),false)
  await assert.rejects(writePlan(()=>assert.fail(),{locks:{request(){throw Error('denied')}}}),/denied/)
})

function handoff(){
  const tab=new Map()
  const scratch={setItem:(k,v)=>tab.set(k,v),getItem:k=>tab.get(k)??null,removeItem:k=>tab.delete(k)}
  const lock=Promise.withResolvers()
  const broker={locks:{request:(key,op)=>lock.promise.then(op)}}
  return {tab,scratch,lock,broker}
}

test('Reload while waiting on a lock recovers a validated edit once and cancels the old writer',async()=>{
  const storage=memory(),{tab,scratch,lock,broker}=handoff()
  const first=openPlan(storage,scratch)
  first.state.done.push('sapporo/odori')
  const write=first.enqueue(broker)
  first.leave()
  const second=openPlan(storage,scratch)
  assert.ok(second.resume())
  assert.deepEqual(second.state.done,['sapporo/odori'])
  assert.equal(tab.size,0)
  assert.equal(second.resume(),false)
  const replacement=second.enqueue(broker)
  lock.resolve()
  assert.equal(await write,null)
  assert.ok(await replacement)
  assert.deepEqual(openPlan(storage).state.done,['sapporo/odori'])
  second.leave()
  assert.equal(tab.size,0)
})

test('A reload never replays a damaged handoff or replaces another tab’s newer edit',async()=>{
  for(const mode of ['newer','invalid','missing','denied']){
    const storage=memory(),{tab,scratch,lock,broker}=handoff()
    const first=openPlan(storage,scratch)
    first.state.done.push('sapporo/odori')
    const write=first.enqueue(broker)
    if(mode==='denied')scratch.setItem=()=>{throw Error('unavailable')}
    first.leave()
    const key=storeKey+'.pending'
    if(mode==='newer')storage.setItem(storeKey,JSON.stringify(fixture()))
    if(mode==='invalid')tab.set(key,JSON.stringify({base:null,edit:{done:['invalid']}}))
    if(mode==='missing')tab.set(key,'{')
    const second=openPlan(storage,scratch)
    assert.equal(second.resume(),false)
    assert.deepEqual(second.state,mode==='newer'?fixture():readState())
    assert.equal(tab.size,0)
    lock.resolve()
    assert.equal(await write,null)
    assert.deepEqual(openPlan(storage).state,second.state)
  }
})

test('Back preserves the visible draft, leaving a different page’s handoff untouched',()=>{
  const {tab,scratch}=handoff(),storage=memory()
  const previous=openPlan(storage,scratch)
  previous.leave()
  const foreign=JSON.stringify({base:null,edit:fixture()})
  tab.set(storeKey+'.pending',foreign)
  assert.equal(previous.returnToPage(),false)
  assert.deepEqual(previous.state,readState())
  assert.equal(tab.get(storeKey+'.pending'),foreign)
})

test('Back retries its own queued edit even if tab storage was denied, unless another plan won',async()=>{
  for(const mode of ['denied','navigation','conflict']){
    const {tab,scratch,lock,broker}=handoff(),storage=memory()
    if(mode==='denied')scratch.setItem=()=>{throw Error('unavailable')}
    const previous=openPlan(storage,scratch)
    previous.state.done.push('sapporo/odori')
    const waiting=previous.enqueue(broker)
    previous.leave()
    if(mode==='navigation')storage.setItem(storeKey,JSON.stringify(readState({day:1})))
    if(mode==='conflict')storage.setItem(storeKey,JSON.stringify(fixture()))
    const retry=previous.returnToPage()
    assert.equal(tab.size,0)
    assert.equal(retry,mode!=='conflict')
    if(retry)assert.ok(await previous.enqueue({}))
    else assert.equal(previous.issue,'conflict')
    lock.resolve()
    assert.equal(await waiting,null)
    assert.deepEqual(openPlan(storage).state,mode==='conflict'?fixture():previous.state)
  }
})
