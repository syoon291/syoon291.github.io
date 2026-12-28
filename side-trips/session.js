import { readState } from './model.js'
import { matchesPlan,planSignature } from './safe-copy.js'

export const storeKey='sidetrips.local.1'

// Keep comparison and write in one synchronous critical section. Web Locks
// serializes it across tabs. Older browsers still check the saved content.
export async function writePlan(operation,broker=globalThis.navigator){
  const locks=broker?.locks
  if(!locks?.request)return operation()
  return locks.request(storeKey,operation)
}

export function openPlan(storage,tab){
  const pendingKey=storeKey+'.pending'
  let page=0,waiting=0,retryOnReturn=false,ownPending=null
  let baseline,damaged=false,issue='',unsaved=false
  let state=readState()
  try{
    baseline=storage.getItem(storeKey)
    if(baseline!==null){
      const raw=JSON.parse(baseline)
      state=readState(raw)
      // Keep usable entries in this tab, but preserve the original before any lossy rewrite.
      if(!matchesPlan(raw,state))throw Error('Invalid plan')
    }
  }catch{
    damaged=typeof baseline==='string'
    issue=damaged?'damaged':'unavailable'
  }
  function checkStorage(){
    try{
      const latest=storage.getItem(storeKey)
      if(baseline===undefined){
        // The first read failed. Never replace content we have not seen.
        if(latest!==null)return issue='conflict'
        baseline=null
      }
      if(latest===baseline)return issue=damaged?'damaged':''
      if(damaged||latest===null)return issue='conflict'
      const raw=JSON.parse(latest),other=readState(raw)
      if(!matchesPlan(raw,other))return issue='conflict'
      const prior=readState(JSON.parse(baseline??'{}'))
      if(planSignature(other)!==planSignature(prior))return issue='conflict'
      baseline=latest
      issue=''
    }catch{issue='unavailable'}
    return issue
  }
  function status(){return issue||(unsaved?'unavailable':'')}
  function save({recover=false}={}){
    unsaved=true
    // Only the explicit backup confirmation can replace the exact unreadable
    // text seen at startup. Normal navigation and edits always leave it alone.
    const problem=checkStorage()
    if(problem&&!(problem==='damaged'&&recover))return false
    try{
      const value=JSON.stringify(state)
      storage.setItem(storeKey,value)
      baseline=value
      damaged=false
      issue=''
      unsaved=false
      return true
    }catch{issue='unavailable';return false}
  }
  // A reload can cancel a queued lock. Hand off only ordinary edits from
  // this tab. Confirmations such as a restore never enter this queue.
  async function enqueue(broker){
    const started=page
    waiting++
    try{
      return await writePlan(()=>started===page?save():null,broker)
    }catch{
      if(started!==page)return null
      unsaved=true;issue='unavailable'
      return false
    }finally{
      if(started===page)waiting--
    }
  }
  function leave(){
    page++
    retryOnReturn=waiting>0&&!status()&&baseline!==JSON.stringify(state)
    waiting=0
    if(!retryOnReturn||!tab)return
    ownPending=JSON.stringify({base:baseline,edit:state})
    try{tab.setItem(pendingKey,ownPending)}
    catch{ /* Some browsers block tab storage. Do not bypass the lock. */ }
  }
  // A page in the back/forward cache keeps its own state, DOM and dialogs.
  // Never load a different document's handoff into that live interface.
  function returnToPage(){
    const retry=retryOnReturn
    retryOnReturn=false
    if(ownPending!==null){
      try{if(tab?.getItem(pendingKey)===ownPending)tab.removeItem(pendingKey)}
      catch{ /* The in-memory edit still exists. */ }
      ownPending=null
    }
    checkStorage()
    return retry&&!status()
  }
  function resume(){
    try{
      const text=tab?.getItem(pendingKey)
      if(!text)return false
      tab.removeItem(pendingKey)
      if(status()||storage.getItem(storeKey)!==baseline)return false
      const {base,edit}=JSON.parse(text)
      if(base!==baseline)return false
      const next=readState(edit)
      if(!matchesPlan(edit,next))return false
      Object.assign(state,next)
      return true
    }catch{return false}
  }
  return {
    state,check(){checkStorage();return status()},save,enqueue,leave,resume,returnToPage,
    get page(){return page},
    get damagedText(){return damaged?baseline:null},
    get issue(){return status()}
  }
}
