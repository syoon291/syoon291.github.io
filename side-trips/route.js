// Only edits are persisted. The bundled guide remains the reference copy.
import { validDay } from './signals.js'
export const boxes={
  sapporo:[43.042,141.295,43.074,141.372],kobe:[34.671,135.169,34.726,135.213],
  chiangmai:[18.775,98.968,18.803,99.008],cebu:[10.282,123.887,10.314,123.92]
}
export const maxStops=10
export const maxPins=60
const minutes=time=>Number(time.slice(0,2))*60+Number(time.slice(3,5))
const fmt=n=>String(n).padStart(2,'0')
const hhmm=m=>fmt(Math.floor(m/60))+':'+fmt(m%60)
const timeOK=s=>typeof s==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s)
export const listOf=value=>Array.isArray(value)?value:[]
export function trimText(raw,limit,required=false){
  if(raw!=null&&typeof raw!=='string')throw Error('Use text for the name or note.')
  const str=(raw||'').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu,' ').trim()
  if(required&&!str)throw Error('Give the place a name.')
  if(str.length>limit)throw Error('Keep this under '+limit+' characters.')
  return str
}
export function inBounds(city,point){
  const [south,west,north,east]=boxes[city.id]
  return Array.isArray(point)&&point.length===2&&point.every(Number.isFinite)&&
    point[0]>=south&&point[0]<=north&&point[1]>=west&&point[1]<=east
}
export function customStop(city,raw){
  if(!inBounds(city,raw.point))throw Error('Choose a point inside this city map. Use the wider view to see the full area.')
  if(typeof raw.id!=='string'||!/^pin-[a-zA-Z0-9_-]{1,60}$/.test(raw.id))throw Error('This pin needs an identifier.')
  const name=trimText(raw.name,80,true).replace(/\s+/g,' ')
  const local=trimText(raw.local,100)
  const point=raw.point.map(n=>Number(n.toFixed(6)))
  const mins=raw.mins??30
  if(!Number.isInteger(mins)||mins<5||mins>360)throw Error('Allow between 5 and 360 minutes.')
  return {id:raw.id,name,local,point,mins,time:'10:00',type:'Your pin',custom:true,
    intro:'Saved on your map.',tip:'Check the exact entrance and opening times before you set out.'}
}
export function defaultDay(city,index){
  return {ids:[...city.days[index].stops],lengths:{},start:'',pace:'regular'}
}
export function readPlan(city,data={}){
  const custom=[]
  for(const item of listOf(data?.custom).slice(0,maxPins)){
    try{
      const stop=customStop(city,item)
      if(!custom.some(p=>p.id===stop.id))custom.push(stop)
    }catch{ /* A saved pin outside the map must not damage other days. */ }
  }
  const all=city.stops.concat(custom)
  const ids=new Set(all.map(s=>s.id))
  const notes={}
  for(const id of ids){
    try{
      const note=trimText(data?.notes?.[id],800)
      if(note)notes[id]=note
    }catch{ /* Ignore non-text values. */ }
  }
  const saved=[...new Set(listOf(data?.saved).filter(id=>ids.has(id)))]
  const days=city.days.map((_,index)=>{
    const d=data?.days?.[index],day=defaultDay(city,index)
    if(!d)return day
    const order=[...new Set(listOf(d.ids).filter(id=>ids.has(id)))].slice(0,maxStops)
    if(order.length)day.ids=order
    if(timeOK(d.start))day.start=d.start
    if(['regular','easy','quick'].includes(d.pace))day.pace=d.pace
    for(const id of day.ids){
      const mins=d.lengths?.[id]
      if(Number.isInteger(mins)&&mins>=5&&mins<=360)day.lengths[id]=mins
    }
    return day
  })
  const date=validDay(data?.date)&&data.date>='2000-01-01'&&data.date<='2099-12-30'?data.date:''
  const plan={custom,notes,saved,days,date}
  for(let i=0;i<days.length;i++)if(schedule(city,plan,i).overrun)days[i]=defaultDay(city,i)
  return plan
}
export const cityWithPins=(city,plan)=>({...city,stops:city.stops.concat(plan.custom).map(p=>({...p,note:plan.notes[p.id]||''}))})
export function metres(from,to){
  const dy=(from[0]-to[0])*111195
  const dx=(from[1]-to[1])*111195*Math.cos((from[0]+to[0])*Math.PI/360)
  return Math.round(Math.hypot(dx,dy))
}
export function transfer(city,before,after,pace='regular'){
  // Preserve the original route's buffer, which can include a meal break.
  const adjacent=city.days.some(d=>{
    const i=d.stops.indexOf(before.id)
    return i>=0&&d.stops[i+1]===after.id
  })
  const distance=metres(before.point,after.point)
  const ratio=pace==='easy'?1.35:1
  const estimate=Math.max(5,5*Math.ceil((distance*1.25/75*ratio)/5))
  const planned=adjacent?minutes(after.time)-minutes(before.time)-before.mins:0
  const gap=adjacent?(pace!=='easy'?planned:Math.max(planned+5,estimate)):estimate
  return {gap,distance,estimate,adjacent}
}
export function schedule(base,plan,index){
  const city=cityWithPins(base,plan),edits=plan.days[index],original=base.days[index]
  const stops=edits.ids.map(id=>city.stops.find(s=>s.id===id))
  const changed=original.stops.join('/')!==edits.ids.join('/')
  const day={...original,stops:edits.ids,changed}
  if(changed){
    day.title=stops.length===1?stops[0].name:stops[0].name+' to '+stops.at(-1).name
    day.tip='Your route through '+city.name+'. Times include a buffer between stops. Check the walking directions for the actual paths.'
  }
  let time=minutes(edits.start||stops[0].time)
  const legs=[]
  const timed=stops.map((s,i)=>{
    if(i){
      const t=transfer(base,stops[i-1],s,edits.pace)
      // An evening market or dinner is still an evening plan if another
      // stop has been removed. Never silently pull it forward to lunchtime.
      const earliest=({sunday:1080,ippei:1020})[s.id]||0
      t.gap=Math.max(t.gap,earliest-time)
      time+=t.gap
      legs.push(t)
    }
    const visit=edits.pace==='quick'&& !['Lunch','Breakfast','Dinner','Ropeway'].includes(s.type)
      ?Math.max(5,Math.round(s.mins*.75/5)*5):s.mins
    const mins=edits.lengths[s.id]??visit
    const item={...s,time:hhmm(time),mins}
    time+=mins
    return item
  })
  city.stops=city.stops.map(s=>timed.find(t=>t.id===s.id)||s)
  city.days=base.days.map((d,i)=>i===index?day:d)
  return {city,day,stops:timed,overrun:time>=1440,end:time,legs,plan,index}
}
export function changeStops(day,key,id){
  const i=day.ids.indexOf(id)
  if(key==='add'){
    if(i>=0)throw Error('This place is already in your day.')
    if(day.ids.length>=maxStops)throw Error('Use up to ten stops in one day. Remove a stop first.')
    day.ids.push(id);return
  }
  if(i<0)throw Error('Choose a stop in this day.')
  if(key==='remove'){
    if(day.ids.length===1)throw Error('Keep at least one stop. Add another place first.')
    day.ids.splice(i,1)
    delete day.lengths[id]
    return
  }
  const next=i+(key==='earlier'?-1:1)
  if(!['earlier','later'].includes(key)||next<0||next>=day.ids.length)return
  ;[day.ids[i],day.ids[next]]=[day.ids[next],day.ids[i]]
}

// Removing a place is different from taking it off one route. Preview every
// affected day and refuse to leave a field note or an empty day behind.
export function pinRemoval(state,base,id){
  const plan=state.plans[base.id]
  const pin=plan?.custom.find(s=>s.id===id)
  if(!pin||base.id!==state.city)throw Error('Choose one of your own pins in this city.')
  const affected=plan.days.flatMap((day,i)=>day.ids.includes(id)?[i]:[])
  const only=affected.find(i=>plan.days[i].ids.length===1)
  const linked=state.reports.filter(r=>r.city===base.id&&r.stops.includes(id)).length
  const visit=base.id+'/'+id
  const info={name:pin.name,days:affected.map(i=>i+1),note:!!plan.notes[id],visited:state.done.includes(visit),linked}
  if(linked)return {...info,issue:'Move the linked field '+(linked===1?'note to another stop':'notes to other stops')+' before deleting this pin.'}
  if(only!==undefined)return {...info,issue:'Add another stop to day '+(only+1)+' first. Each day needs at least one place.'}
  const next=structuredClone(state)
  const changed=next.plans[base.id]
  changed.custom=changed.custom.filter(s=>s.id!==id)
  changed.saved=changed.saved.filter(key=>key!==id)
  delete changed.notes[id]
  next.done=next.done.filter(key=>key!==visit)
  for(const i of affected){
    changeStops(changed.days[i],'remove',id)
    if(schedule(base,changed,i).overrun)return {...info,issue:'The new route would run past midnight on day '+(i+1)+'. Adjust that day’s timing first.'}
  }
  return {...info,next}
}
