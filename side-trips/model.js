import { sapporo, kobe } from './japan.js'
import { chiangmai, cebu } from './asia.js'
import { photos } from './photos/catalog.js'
import { makeReport, parseAccounts } from './signals.js'
import { readPlan, cityWithPins } from './route.js'
export const cities=[sapporo,kobe,chiangmai,cebu]
export const photo=id=>photos.find(p=>p.id===id)
export const cover=city=>photos.find(p=>p.city===city.id&&p.hero)
export const cityFor=id=>cities.find(c=>c.id===id)||cities[0]
export const getStop=(city,id)=>city.stops.find(p=>p.id===id)
export const stopsFor=(city,i)=>city.days[i].stops.map(id=>getStop(city,id)).filter(Boolean)
export const toMinutes=time=>Number(time.slice(0,2))*60+Number(time.slice(3,5))
export const clock=mins=>[Math.floor(mins/60),mins%60].map(n=>String(n).padStart(2,'0')).join(':')
export const endTime=stop=>clock(toMinutes(stop.time)+stop.mins)
export function duration(mins) {
  const h=Math.floor(mins/60), m=mins%60
  return [h?h+' hr':'',m?m+' min':''].filter(Boolean).join(' ')
}
export function directions(stops) {
  if(!stops.length)return []
  if(stops.length===1)return [{start:1,end:1,url:pin(stops[0])}]
  const routes=[]
  for(let i=0;i<stops.length-1;i+=4){
    const section=stops.slice(i,i+5).map(p=>p.point.join(','))
    const q=new URLSearchParams({api:1,origin:section[0],destination:section.at(-1),travelmode:'walking'})
    if(section.length>2)q.set('waypoints',section.slice(1,-1).join('|'))
    routes.push({start:i+1,end:i+section.length,url:'https://www.google.com/maps/dir/?'+q})
  }
  return routes
}
export const pin=stop=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(stop.point.join(','))
export const listing=(stop,city)=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([stop.local||stop.name,city.name,city.country].join(' '))
export function readState(data={}) {
  const city=cityFor(data?.city)
  const day=Number.isInteger(data?.day)&&city.days[data.day]?data.day:0
  const plans=Object.fromEntries(cities.map(c=>[c.id,readPlan(c,data?.plans?.[c.id])]))
  const populated=cities.map(c=>cityWithPins(c,plans[c.id]))
  const keys=new Set(populated.flatMap(c=>c.stops.map(s=>c.id+'/'+s.id)))
  const done=Array.isArray(data?.done)?[...new Set(data.done.filter(s=>keys.has(s)))]:[]
  const reports=[],accounts={}
  if(Array.isArray(data?.reports)){
    for(const r of data.reports.slice(0,250)){
      const c=populated.find(c=>c.id===r?.city)
      if(!c||reports.some(s=>s.id===r.id))continue
      try {
        const note=makeReport(r,c,r.stops[0],r.id,r.observed)
        if(!reports.some(s=>s.city===c.id&&s.url===note.url))reports.push(note)
      } catch { /* Skip a corrupt note without losing the rest of the guide. */ }
    }
  }
  for(const c of cities){
    const value=data?.accounts?.[c.id]
    if(Array.isArray(value)&&value.every(v=>typeof v==='string')){
      try { accounts[c.id]=parseAccounts(value.join('\n')) } catch { /* No saved sources. */ }
    }
  }
  return {city:city.id,day,done,reports,accounts,plans}
}
export const visited=(state,city)=>state.done.filter(s=>s.startsWith(city.id+'/')).map(s=>s.slice(city.id.length+1))
export function checkIn(state,city,id){
  const key=city.id+'/'+id
  if(state.done.includes(key)) state.done=state.done.filter(s=>s!==key)
  else state.done.push(key)
}
