const here = require('node:url').pathToFileURL(__filename)
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { stat } = require('node:fs/promises')
const { cities, photo, cover, stopsFor, toMinutes, directions, pin, readState, visited, checkIn } = require('../../../side-trips/model.js')
const { spread,project } = require('../../../side-trips/map.js')
const { safeURL } = require('../../../side-trips/common/ui.js')
for(const c of cities){
  test(c.name+' · sources, photos, local times and phrases',async()=>{
    assert.ok(cover(c))
    assert.equal(c.stops.length,new Set(c.stops.map(s=>s.id)).size)
    for(const [i,d] of c.days.entries()){
      let end=0
      assert.equal(stopsFor(c,i).length,d.stops.length)
      for(const s of stopsFor(c,i)){
        assert.ok(toMinutes(s.time)>=end,s.name+' time overlaps the preceding stop')
        end=toMinutes(s.time)+s.mins
        assert.ok(end<1440)
      }
    }
    for(const s of c.stops){
      assert.ok(safeURL(s.source[1]),s.id)
      assert.ok(s.point.length===2&&s.point.every(Number.isFinite))
      assert.ok(s.say.length===3&&s.say.every(Boolean),s.id)
      if(s.photo)assert.ok((await stat(new URL('../../../side-trips/'+photo(s.photo).src,here))).size>5000)
    }
    assert.ok((await stat(new URL('../../../side-trips/maps/'+c.id+'.json',here))).size>2000)
  })
  test(c.name+' · pin targets on phone and desktop',()=>{
    for(let i=0;i<c.days.length;i++)for(const width of [284,355,566]){
      const points=stopsFor(c,i).map(s=>s.point)
      const {xy}=project(points,width,330)
      const pins=spread(points.map(xy),width,330)
      for (const [j,[x,y]] of pins.entries()){
        assert.ok(x>=22&&x<=width-22&&y>=22&&y<=330-22)
        assert.ok(pins.slice(j+1).every(([u,v])=>Math.hypot(u-x,v-y)>=44))
      }
    }
  })
}
test('Long directions repeat a single stop at each handoff and use three or fewer waypoints',()=>{
  const stops=[...cities[0].stops,...cities[1].stops]
  const routes=directions(stops)
  const path=[]
  for(const r of routes){
    const q=new URL(r.url).searchParams
    assert.equal(q.get('api'),'1')
    const mid=q.get('waypoints')?.split('|')||[]
    assert.ok(mid.length<=3)
    if(path.length)assert.equal(path.pop(),q.get('origin'))
    path.push(q.get('origin'),...mid,q.get('destination'))
  }
  assert.deepEqual(path,stops.map(s=>s.point.join(',')))
  assert.equal(directions(stops.slice(0,1))[0].url,pin(stops[0]))
})
test('Visit checks stay local to the city and survive reload',()=>{
  let state=readState({city:'x',day:999})
  assert.equal(state.day,0)
  const c=cities[0],id=c.stops[0].id
  checkIn(state,c,id)
  state=readState(JSON.parse(JSON.stringify(state)))
  assert.deepEqual(visited(state,c),[id])
  assert.deepEqual(visited(state,cities[1]),[])
  checkIn(state,c,id)
  assert.deepEqual(visited(state,c),[])
})

const { nearby, layoutLabels } = require('../../../side-trips/labels.js')
test('Map keeps legible stop names and station labels away from other labels',()=>{
  for(const c of cities)for(let i=0;i<c.days.length;i++)for(const width of [284,350,574]){
    const stops=stopsFor(c,i)
    const {xy}=project(stops.map(s=>s.point),width,376)
    const markers=spread(stops.map(s=>xy(s.point)),width,376)
    const poi=nearby[c.id].map(([n,y,x,rail])=>[n,xy([y,x]),rail])
    const labels=layoutLabels(stops,markers,width,376,s=>s.length*7,poi)
    assert.ok(labels.filter(l=>l.kind==='stop').length>=Math.min(3,stops.length),c.name)
    for(const [index,label] of labels.entries()){
      const [x,y,a,b]=label.rect
      assert.ok(x>=0&&x+a<=width&&y>=0&&y+b<=376)
      for(const {rect:[l,t,w,h]} of labels.slice(index+1))assert.ok(l>=x+a||l+w<=x||t>=y+b||t+h<=y)
    }
  }
})

const { evidence, reportsFor, metrics, kinds, stances, questions } = require('../../../side-trips/evidence.js')
test('Field notes identify a real stop, a unique source and a clear type',()=>{
  const urls=new Set()
  for(const r of evidence){
    const city=cities.find(c=>c.id===r.city)
    assert.ok(city)
    assert.ok(r.stops.length&&r.stops.every(id=>city.stops.find(s=>s.id===id)),r.id)
    assert.ok(kinds[r.kind]&&stances[r.stance]&&safeURL(r.url))
    assert.ok(!urls.has(r.url))
    urls.add(r.url)
    if(r.kind==='lead')assert.equal(r.stance,'unreviewed')
    if(r.kind==='comment')assert.equal(r.likes,undefined)
  }
  for(const c of cities)for(const [i,d] of c.days.entries()) {
    assert.ok(questions[c.id][i])
    assert.ok(reportsFor(evidence,c,d.stops).length>0)
  }
})
test('Unknown counts are omitted, a real zero remains and diary likes stay distinct',()=>{
  assert.deepEqual(metrics({likes:1,likesFor:'diary',shares:null,replies:1,reposts:0}),['1 diary like','1 reply','0 reposts'])
})
