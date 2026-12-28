const {test} = require('node:test')
const assert = require('node:assert/strict')
const { cities, readState, toMinutes } = require('../../../side-trips/model.js')
const { readPlan,schedule } = require('../../../side-trips/route.js')
const { checkStop, warningsFor, localToday, plusDays, zooClosed } = require('../../../side-trips/hours.js')
const all=cities.flatMap(c=>c.stops)
const check=(id,date,time,mins)=>{const s=all.find(s=>s.id===id);return checkStop({...s,time:time??s.time,mins:mins??s.mins},date)}
const closed=(id,date)=>check(id,date)?.type==='closed'
test('Local day math is independent of the browser time zone and respects the date line',()=>{
  assert.equal(plusDays('2026-12-31',1),'2027-01-01')
  assert.equal(plusDays('2028-03-01',-1),'2028-02-29')
  assert.equal(plusDays('2027-02-29',1),'')
  const now=new Date('2026-12-31T15:30:00Z')
  assert.deepEqual(cities.map(c=>localToday(c,now)),['2027-01-01','2027-01-01','2026-12-31','2026-12-31'])
})
test('A day in Sapporo avoids sending people to two closed stops',()=>{
  const c=cities[0],plan=readPlan(c,{date:'2026-12-30'})
  const warnings=warningsFor(schedule(c,plan,1))
  assert.match(warnings.find(w=>w.id==='zoo').message,/Both the zoo and Rokkatei/)
  assert.ok(closed('rokkatei','2026-12-31'))
  assert.ok(!closed('rokkatei','2027-02-23'))
  assert.ok(closed('tv','2027-01-01'))
  assert.equal(check('garaku','2027-01-01').type,'check')
  assert.ok(!check('garaku','2027-01-07'))
  assert.ok(closed('haru','2027-01-06'))
})
test('Zoo rules distinguish spring shutdown, August shift and winter entry cutoff',()=>{
  for(const d of ['01-13','04-12','04-16','04-28','08-04','08-25','11-08','11-12','11-24','12-31'])assert.ok(zooClosed('2027-'+d),d)
  for(const d of ['01-06','04-11','04-17','08-11','11-13','12-28'])assert.equal(zooClosed('2027-'+d),false,d)
  assert.match(check('zoo','2027-01-07','15:30',5).message,/15:30/)
  assert.equal(check('zoo','2027-07-01','15:30',40),null)
  assert.match(check('zoo','2027-01-07','15:10',55).message,/16:00/)
})
test('Kobe calendars override weekly and last Monday rules including reopened dates',()=>{
  for(const d of ['2026-12-28','2027-01-04','2027-01-11','2027-02-22'])assert.equal(check('minsei',d),null,d)
  for(const d of ['2026-12-22','2027-01-01','2027-01-12','2027-02-24'])assert.ok(closed('minsei',d))
  assert.ok(closed('ippei','2026-12-30'))
  assert.ok(closed('ippei','2027-01-05'))
  assert.equal(check('ippei','2027-01-06'),null)
  assert.ok(closed('nishimura','2027-03-31'))
  assert.equal(check('nishimura','2027-03-29'),null)
  assert.equal(closed('garden','2027-01-21'),false)
  assert.equal(closed('garden','2027-01-22'),true)
  assert.equal(closed('garden','2027-02-19'),true)
  assert.equal(closed('garden','2027-02-20'),false)
})
test('Services, early lines, last order and split museum hours are separate',()=>{
  assert.equal(check('garaku','','11:20'),null)
  assert.match(check('garaku','','11:00').message,/11:30/)
  assert.match(check('garaku','','15:01').message,/last order/)
  assert.match(check('museum','','11:30',30).message,/break/)
  assert.equal(check('museum','','13:00',45),null)
  assert.equal(check('basilica','2027-01-08').type,'check')
  assert.match(check('basilica','2027-02-05').message,/service/)
  assert.equal(check('sunday','2027-02-07'),null)
  assert.ok(closed('sunday','2027-02-06'))
})
test('Pace options affect walking buffers or visits while explicit durations take priority',()=>{
  const c=cities[0],plan=readPlan(c)
  const base=schedule(c,plan,0)
  plan.days[0].pace='easy'
  assert.ok(schedule(c,plan,0).legs[1].gap>base.legs[1].gap)
  plan.days[0].pace='quick'
  const quick=schedule(c,plan,0)
  assert.ok(quick.stops[0].mins<base.stops[0].mins)
  assert.equal(quick.stops[2].mins,base.stops[2].mins)
  plan.days[0].lengths.odori=55
  plan.days[0].start='10:45'
  const custom=schedule(c,plan,0)
  assert.equal(toMinutes(custom.stops[1].time),toMinutes('10:45')+55+custom.legs[0].gap)
  assert.deepEqual(readState({plans:{sapporo:plan}}).plans.sapporo,plan)
  plan.days[0].start='23:30'
  assert.equal(schedule(c,plan,0).overrun,true)
})
test('Original itineraries have no accidental time conflicts when no date is known',()=>{
  for(const city of cities)for(const [i] of city.days.entries()){
    assert.deepEqual(warningsFor(schedule(city,readPlan(city),i)),[])
  }
})
