const here = require('node:url').pathToFileURL(__filename)
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const { cities, stopsFor, readState, toMinutes } = require('../../../side-trips/model.js')
const { customStop, boxes, changeStops, readPlan, schedule, inBounds, transfer } = require('../../../side-trips/route.js')
const { project } = require('../../../side-trips/map.js')
const city=cities[0],pin={id:'pin-01',name:'Coffee',local:'コーヒー',point:[43.0601,141.353],mins:15}
test('The initial guide keeps every editorial arrival, gap and visit length',()=>{
  for(const c of cities){
    const plan=readPlan(c)
    for(const [i,d] of c.days.entries()){
      const {stops,day,overrun,legs}=schedule(c,plan,i)
      assert.equal(overrun,false)
      assert.equal(day.tip,d.tip)
      assert.deepEqual(stops.map(s=>s.time),stopsFor(c,i).map(s=>s.time))
      assert.equal(legs.length,stops.length-1)
      assert.ok(legs.every(l=>l.gap>=0&&l.adjacent&&l.distance>0))
    }
  }
})
test('A dropped pin round-trips at both sizes inside the offline map bounds',async()=>{
  for(const c of cities){
    const source=JSON.parse(await readFile(new URL('../../../side-trips/maps/'+c.id+'.json',here)))
    assert.deepEqual(boxes[c.id],source.box)
    for(const w of [250,570]){
      const {xy,coordinates}=project(c.stops.map(p=>p.point),w,260)
      for(const s of c.stops){
        assert.ok(inBounds(c,s.point))
        assert.deepEqual(coordinates(xy(s.point)),s.point)
      }
    }
  }
})
test('Reordering is isolated, last stop is protected and the optional café can replace the zoo',()=>{
  const plan=readPlan(city)
  const d=plan.days[1]
  changeStops(d,'remove','zoo');changeStops(d,'add','rokkatei')
  const result=schedule(city,plan,1)
  assert.equal(result.day.changed,true)
  assert.equal(result.stops.at(-1).id,'rokkatei')
  assert.equal(city.days[1].stops.at(-1),'zoo')
  assert.throws(()=>changeStops(d,'add','rokkatei'))
  changeStops(d,'earlier','rokkatei')
  assert.equal(d.ids.at(-2),'rokkatei')
  while(d.ids.length>1)changeStops(d,'remove',d.ids[0])
  assert.throws(()=>changeStops(d,'remove',d.ids[0]))
})
test('Custom corner, visit check, local note and source survive a reload together',()=>{
  const raw=readState(),plan=raw.plans.sapporo
  plan.custom.push(customStop(city,pin))
  plan.notes[pin.id]='My coffee order'
  plan.saved=[pin.id];raw.done=['sapporo/'+pin.id]
  raw.reports=[{id:'r1',city:'sapporo',stops:[pin.id],observed:'2026-10-10',url:'https://x.com/test/status/123',summary:'Limited weekday menu'}]
  changeStops(plan.days[0],'add',pin.id)
  const saved=readState(JSON.parse(JSON.stringify(raw)))
  assert.deepEqual(saved.done,raw.done)
  assert.equal(saved.reports[0].summary,'Limited weekday menu')
  const route=schedule(city,saved.plans.sapporo,0)
  assert.equal(route.stops.at(-1).note,plan.notes[pin.id])
  assert.equal(route.stops.at(-1).local,pin.local)
  assert.equal(route.stops.at(-1).mins,15)
  assert.equal(route.stops.length,5)
  for(const [i,p] of route.stops.entries()){
    if(!i)continue
    const before=route.stops[i-1]
    assert.ok(toMinutes(p.time)>toMinutes(before.time)+before.mins)
  }
})
test('Invalid pins, unexpected identifiers, excessive visits and overruns do not replace the guide',()=>{
  for(const bad of [{id:'__proto__'},{name:'   '},{point:[0,140]},{point:['43','141']},{mins:0},{mins:600}]){
    assert.throws(()=>customStop(city,{...pin,...bad}))
  }
  const plan=readPlan(city,{custom:[null,{},pin,pin],notes:{bad:'secret'},saved:['missing',pin.id],days:[{ids:['odori','bad','odori']},{ids:['park','zoo'],start:'23:59'}]})
  assert.equal(plan.custom.length,1)
  assert.deepEqual(plan.notes,{})
  assert.deepEqual(plan.days[0].ids,['odori'])
  assert.deepEqual(plan.days[1].ids,city.days[1].stops)
  assert.deepEqual(plan.saved,[pin.id])
})
test('The evening market stays in the evening if lunch is skipped',()=>{
  const c=cities[2],plan=readPlan(c)
  changeStops(plan.days[0],'remove','chicken')
  changeStops(plan.days[0],'add','sunday')
  const {stops}=schedule(c,plan,0)
  assert.equal(stops.at(-1).time,'18:00')
  assert.ok(transfer(city,city.stops[1],city.stops[6],'easy').estimate>transfer(city,city.stops[1],city.stops[6]).estimate)
})
