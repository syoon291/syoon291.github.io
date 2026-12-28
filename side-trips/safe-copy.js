import { cities, readState } from './model.js'
import { warningsFor, plusDays } from './hours.js'

const schema='side-trips/1'
const byteLimit=6*1024*1024
const json=value=>JSON.stringify(value)
const record=value=>value&&typeof value==='object'&&!Array.isArray(value)
// Compare the source to the sanitized result. Unlike startup recovery, a
// restore must reject partial, unknown or malformed entries before replacing
// even one of the traveller's plans.
function sameShape(a,b,depth=0){
  if(a===b)return true
  if(depth>12)return false
  if(Array.isArray(a))return Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>sameShape(v,b[i],depth+1))
  if(!record(a)||!record(b))return false
  const keys=Object.keys(a)
  return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&sameShape(a[k],b[k],depth+1))
}
export function matchesPlan(raw,normalized){
  return sameShape(raw,JSON.parse(json(normalized)))
}
export function validateBackup(doc){
  if(doc?.schema!==schema||!record(doc.state)||typeof doc.savedAt!=='string'||!Number.isFinite(Date.parse(doc.savedAt))||
    new Date(doc.savedAt).toISOString()!==doc.savedAt||Object.keys(doc).length!==3)throw Error('Choose a Side Trips backup. A public sample belongs in Field notes.')
  const normalized=readState(doc.state)
  if(!matchesPlan(doc.state,normalized))throw Error('This backup contains an incomplete or unrecognized entry. Your plans are unchanged.')
  return normalized
}
export function backupText(state){
  const text=json({schema,savedAt:new Date().toISOString(),state})
  if(new TextEncoder().encode(text).length>byteLimit)throw Error('The backup is too large to restore. Keep it under 6 MB.')
  validateBackup(JSON.parse(text))
  return text
}
export async function loadBackup(file){
  if(!file||file.size>byteLimit)throw Error('Select a Side Trips backup no larger than 6 MB.')
  let doc
  try{doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()))}
  catch{throw Error('This file could not be read as JSON. Your plans are unchanged.')}
  return {state:validateBackup(doc),savedAt:doc.savedAt}
}
export function inventory(state){
  const plans=cities.map(c=>state.plans[c.id])
  return {
    visits:state.done.length,
    pins:plans.reduce((n,p)=>n+p.custom.length,0),
    saved:plans.reduce((n,p)=>n+p.saved.length,0),
    notes:plans.reduce((n,p)=>n+Object.keys(p.notes).length,0),
    reports:state.reports.length,
    accounts:Object.values(state.accounts).flat().length,
    dates:plans.filter(p=>p.date).length
  }
}
export function dayCopy(route,reports,privateNotes=false){
  const {city,day,stops,plan,index,done}=route
  const alerts=warningsFor(route).map(item=>item.name+' · '+item.message)
  const names=new Set(stops.map(p=>p.id))
  // Keep the rest of the city, the saved account list and all other days
  // outside the export input, including when private notes are requested.
  const {stops:allStops,days:allDays,...locale}=city
  const entries=reports.filter(r=>r.city===city.id&&r.stops.some(id=>names.has(id))&&(!r.mine||privateNotes))
  return {city:locale,day,index,stops:stops.map(s=>({...s,note:privateNotes?s.note:''})),
    date:plusDays(plan.date,index),reports:entries,done:privateNotes?done.filter(id=>names.has(id)):[],alerts}
}
export function planSignature(state){
  const {city,day,...content}=state
  return json(content)
}
export function restoreState(state,next,store){
  const before=structuredClone(state)
  Object.assign(state,next)
  if(!store()){
    Object.assign(state,before)
    throw Error('The browser could not save the replacement. Your original plans are still here.')
  }
  return {before,expected:planSignature(state)}
}
