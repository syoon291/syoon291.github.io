const test = require('node:test')
const assert = require('node:assert/strict')
const {walkHere,walkButton,walkProgress,lengthLabel} = require('../../../side-trips/walk.js')
const {cities,readState,checkIn,visited} = require('../../../side-trips/model.js')
const {schedule} = require('../../../side-trips/route.js')
const {warningHeadline} = require('../../../side-trips/timing.js')
const {warningsFor} = require('../../../side-trips/hours.js')
const {notebook} = require('../../../side-trips/notebook.js')
test('Walk starts at the first unchecked place and never marks a skipped stop',()=>{
  const state=readState(),city=cities[0],plan=state.plans.sapporo
  const current=()=>({...schedule(city,plan,0),done:visited(state,city)})
  assert.match(walkButton(current()),/Start day/)
  checkIn(state,city,'zoo')
  checkIn(state,city,'odori')
  checkIn(state,city,'garaku')
  assert.equal(walkProgress(current()).first,'tv')
  assert.equal(walkProgress(current()).visited,2)
  assert.match(walkButton(current()),/Continue day/)
  checkIn(state,city,'tv')
  checkIn(state,city,'arcade')
  assert.equal(walkProgress(current()).first,'')
  assert.match(walkButton(current()),/Review day/)
  checkIn(state,city,'garaku')
  assert.equal(walkProgress(current()).first,'garaku')
})
test('Walk here links pass one destination and no current location',()=>{
  for(const c of cities)for(const s of c.stops){
    const url=new URL(walkHere(s))
    assert.equal(url.origin,'https://www.google.com')
    assert.deepEqual(Object.fromEntries(url.searchParams),{api:'1',destination:s.point.join(','),travelmode:'walking'})
  }
  assert.equal(lengthLabel(23),'Under 50 m')
  assert.equal(lengthLabel(753),'750 m')
  assert.equal(lengthLabel(1340),'1.3 km')
})
test('Phone headline foregrounds primary and alternate closures',()=>{
  const state=readState()
  state.plans.sapporo.date='2026-12-30'
  assert.equal(warningHeadline(warningsFor(schedule(cities[0],state.plans.sapporo,1))),'Zoo and Rokkatei café closed')
  state.plans.kobe.date='2027-01-31'
  assert.equal(warningHeadline(warningsFor(schedule(cities[1],state.plans.kobe,1))),'Nunobiki Herb Gardens closed')
})
test('Custom routes show a source for this day instead of an unrelated recommendation',()=>{
  const plan=readState().plans.sapporo
  plan.days[0].ids=['zoo']
  const note=notebook({view:()=>schedule(cities[0],plan,0),dayIndex:()=>0})
  assert.doesNotMatch(note.teaser(),/soup curry|garaku/i)
  plan.days[0].ids=['garaku']
  assert.match(note.teaser(),/GARAKU/i)
})
