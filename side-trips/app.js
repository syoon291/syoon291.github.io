import { $, action, small, icon, esc, external, copyText, notice, installUI, openSheet } from './common/ui.js'
import { cities, cityFor, getStop, endTime, duration, directions, pin, listing, checkIn, visited, photo, cover } from './model.js'
import { openPlan,storeKey,writePlan } from './session.js'
import { restoreState } from './safe-copy.js'
import { photos } from './photos/catalog.js'
import { mapMarkup, mountMap, osmURL } from './map.js'
import { notebook } from './notebook.js'
import { createReader } from './reader.js'
import { schedule } from './route.js'
import { createPlanner } from './planner.js'
import { dayDate,warningsMarkup } from './timing.js'
import { createWalk,walkButton } from './walk.js'
import { createCopies } from './take.js'
import { mountPhone, dayFromLink } from './phone.js'

const session=openPlan({
  getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value)
},{
  getItem:key=>sessionStorage.getItem(key),setItem:(key,value)=>sessionStorage.setItem(key,value),
  removeItem:key=>sessionStorage.removeItem(key)
})
const recovered=session.resume()
const {state}=session
Object.assign(state,dayFromLink(location.hash))
const warnings={
  conflict:'Another tab changed the saved plans.',
  damaged:'The saved plans can’t be read.',
  unavailable:'This tab can’t save your plans.'
}
function showStorage(){
  const el=$('#save-state')
  const warning=warnings[session.issue]
  el.hidden=!warning
  const help=session.issue==='damaged'?'Keep the original text or restore a private backup. New edits stay in this tab.':
    'New edits stay in this tab. Save a private backup before reloading to see the last saved plans.'
  el.innerHTML=warning?`<div class="callout caution"><strong>${warning}</strong>
    <p>${help}</p>
    <div class="row">${action('Backup & restore','backup','','lock','soft')}${action('Review reload','review-reload','','undo','plain')}</div></div>`:''
  const label=$('#storage-label')
  if(label)label.textContent=warning?'Edits are in this tab only':'Saved in this browser'
  const panel=$('#sheet-save-state')
  if(panel)panel.hidden=!warning
}
async function store(success=''){
  const ok=await session.enqueue()
  if(ok===null)return false
  showStorage()
  if(!ok)notice(warnings[session.issue]+' Edits are in this tab only.')
  else if(success)notice(success)
  return ok
}
// Check that the confirmation is still open after waiting for another tab's
// write. Keep the state swap, disk write and rollback together under one lock.
async function replacePlans(next,{recover=false}={}){
  const panel=$('#sheet-title'),page=session.page
  const expected=JSON.stringify(state)
  try{
    return await writePlan(()=>{
      if(page!==session.page||!panel?.isConnected||!$('#sheet').open||expected!==JSON.stringify(state)){
        throw Error('Your plans changed. Review the replacement again.')
      }
      return restoreState(state,next,()=>session.save({recover}))
    })
  }finally{showStorage()}
}
window.addEventListener('pagehide',session.leave)
window.addEventListener('pageshow',e=>{
  if(!e.persisted)return
  if(session.returnToPage())store('Recovered your last edit')
  showStorage()
})
window.addEventListener('storage',e=>{
  if(e.key===storeKey||e.key===null){
    session.check();showStorage()
    if(session.issue)notice(warnings[session.issue]+' Save a backup before reloading.')
  }
})
function view(){
  const base=cityFor(state.city), plan=state.plans[base.id]
  return {...schedule(base,plan,state.day),done:visited(state,base)}
}
const notes=notebook({view,dayIndex:()=>state.day,customReports:()=>state.reports,more:stop=>reader.buttons(stop)})
const reader=createReader({view,state,store,notes,render})
const planner=createPlanner({view,state,store,replacePlans,render,detail})
createWalk({view,state,store,render,phraseBlock})
function resetSessions(){reader.clear();planner.clear()}
createCopies({state,replacePlans,damagedText:()=>session.damagedText,view,render,notes,reset:resetSessions})
const paintPhone=mountPhone({state,render})
const img=(p,cls='',fetch=false)=>`<img src="${p.src}" alt="${esc(p.alt)}" class="${cls}" ${fetch?'fetchpriority="high"':'loading="lazy"'}>`
const credit=p=>`${external(p.url,p.author)} · ${external(p.licenseUrl,p.license)}`
const chooseCity=()=>openSheet('Choose a city',`<p class="muted">Choose a starting point. Your checkmarks stay with each city.</p>
  ${cities.map(c=>`<button class="city-item" data-do="city" data-id="${c.id}" aria-pressed="${state.city===c.id}">${img(cover(c))}
    <span><strong>${esc(c.name)}</strong><small>${esc(c.country)} · ${c.days.length===1?'1 day':c.days.length+' days'}</small></span>
    ${icon(c.id===state.city?'check':'next')}</button>`).join('')}`)

function gallery(){
  const {city}=view()
  openSheet(city.name+' in pictures',`<p class="small muted">These Wikimedia Commons photos travel with the guide. Follow a credit for the original and its terms.</p>
    ${photos.filter(p=>p.city===city.id).map(p=>`<figure>${img(p,'wide-photo')}<figcaption class="small">${esc(p.alt)}<br>${credit(p)}</figcaption></figure>`).join('')}
    <p class="small rule">Street data © ${external(osmURL,'OpenStreetMap contributors')}, available under the Open Database License.</p>`)
}
function hero(city){
  const p=cover(city)
  return `<section class="hero" aria-labelledby="destination">
    ${img(p,'cover',true)}
    <div class="hero-copy">
      <div class="overline">${esc(city.region)} · ${esc(city.country)}</div>
      <h1 id="destination">${esc(city.name)} <span lang="${city.lang}">${esc(city.local)}</span></h1>
      <p>${esc(city.intro)}</p>
    </div>
    <button data-do="gallery" class="photo-action" aria-label="See photos and credits">${icon('image',17)} ${photos.filter(p=>p.city===city.id).length} <span>photos</span></button>
  </section>`
}
function dayPicker(city){
  return `<nav class="daybar row between" aria-label="Itinerary">
    <div class="row day-options">${city.days.map((d,i)=>`<button data-do="day" data-id="${i}" aria-pressed="${i===state.day}"><strong>Day ${i+1}</strong><span>${esc(state.plans[city.id].days[i].ids.join('/')!==cityFor(city.id).days[i].stops.join('/')?'Your route':d.area)}</span></button>`).join('')}</div>
    <div class="row tools">${action('Field notes','reports','','notes','plain')}${action('Phrases','phrases','','translate','plain')}</div></nav>`
}
function itineraryRow(s,i,done){
  const pic=photo(s.photo),checked=done.includes(s.id)
  return `<li class="stop ${checked?'checked':''}">
    <span class="number" aria-hidden="true"><span>${i+1}</span></span>
    <button class="stop-info" data-do="stop" data-id="${s.id}">
      <span class="intro-line"><time>${s.time}</time><span>${duration(s.mins)}</span> · ${esc(s.type)}</span>
      <strong>${esc(s.name)} ${icon('next',16)}</strong>
      <span class="description">${esc(s.note||s.intro)}</span>
      ${pic?img(pic,'thumbnail'):''}
    </button>
    <button data-do="check" data-id="${s.id}" aria-label="Mark ${esc(s.name)} visited" title="${checked?'Undo visit':'Mark visited'}" aria-pressed="${checked}" class="check-in"><span>${icon('check',15)}</span></button>
  </li>`
}
function locationMap(stops){
  const routes=directions(stops)
  return `<aside id="map-panel" aria-label="Day map">
    <div class="map-frame"><div class="map-head row between"><strong>${stops.length} ${stops.length===1?'stop':'stops'}</strong><span class="small muted">${icon('route',16)} Dots show stop order only</span></div>${mapMarkup()}
      <div class="map-info"><p class="small muted">Select a pin for tips and a phrase to use there.</p>
        <div class="map-links">${routes.map(r=>external(r.url,routes.length>1?`Walk ${r.start}–${r.end}`:stops.length===1?'Open Google Maps':'Walking directions','btn primary')).join('')}</div>
      </div>
    </div>
    ${notes.teaser()}
  </aside>`
}
function phraseBlock(s,city){
  if(!s.say)return ''
  return `<section class="phrase callout">
    <div class="row between"><span class="overline">${esc(city.language)}</span>${small('Copy phrase','copy-phrase',s.id,'copy')}</div>
    <p lang="${city.lang}">${esc(s.say[1])}</p><p class="muted">${esc(s.say[2])}</p>
    <p>${esc(s.say[0])}</p>
  </section>`
}
function phrases(){
  const {city,stops}=view()
  const list=stops.filter(s=>s.say)
  openSheet(city.language+' for today',(list.length?list:city.stops.filter(s=>s.say)).map(s=>`<div><h3>${esc(s.name)}</h3>${phraseBlock(s,city)}</div>`).join(''))
}
function detail(id){
  const {city,stops,done}=view(), s=getStop(city,id)
  if(!s)return
  const pic=photo(s.photo),i=stops.findIndex(p=>p.id===id),next=i>=0?stops[i+1]:null
  openSheet(s.name,`<div class="row between">
    <p class="stop-local" lang="${city.lang}">${esc(s.local||s.point.join(', '))}</p>${small(s.local?'Copy the local name':'Copy coordinates','copy-name',s.id,'copy')}</div>
    ${s.address?`<p class="small muted">${icon('pin',16)} ${esc(s.address)}</p>`:''}
    ${pic?`<figure>${img(pic,'wide-photo cropped')}<figcaption class="small">${credit(pic)}</figcaption></figure>`:''}
    <div><div class="overline">${i<0?'Outside this day':s.time+' – '+endTime(s)} · ${esc(s.type)}</div><p class="detail-intro">${esc(s.intro)}</p></div>
    <p class="tip"><strong>Worth knowing</strong> ${esc(s.tip)}</p>
    <div class="row">${external(pin(s),'Map pin','btn primary')}${external(listing(s,city),'Place listing','btn')}${s.source?external(s.source[1],s.source[0],'link'):''}</div>
    ${s.note?`<p class="callout owner-note">${esc(s.note)}</p>`:''}
    <div class="row">${notes.button(s.id)}${planner.placeButtons(s,i)}</div>
    ${phraseBlock(s,city)}
    <div class="rule row between">${action(done.includes(id)?'Undo visit':'Mark visited','check',id,'check','soft')}
      ${next?action('Next stop','stop',next.id,'next'):action('Back to day','close','','list')}</div>`)
}
function render(){
  const {city,day,stops,done}=view()
  document.title=`${city.name} · Day ${state.day+1} · Side Trips`
  $('#header').innerHTML=`<div class="wrap"><a href="../#side-trips" class="brand" aria-label="Side Trips, back to projects"><span class="symbol">${icon('travel',24)}</span>Side Trips</a>
    <nav aria-label="Destinations"><button type="button" data-do="cities" class="btn">${icon('pin')} ${esc(city.name)} ${icon('down',16)}</button>${small('Share a day','share-day','','share')}</nav></div>`
  $('#app').innerHTML=`<div class="wrap">
    ${hero(city)}
    ${dayPicker(city)}
    <div class="plan-layout">
      <section id="plan" tabindex="-1" aria-labelledby="day-title">
        <div class="overline day-count">Day ${state.day+1} · ${stops[0].time} – ${endTime(stops.at(-1))} · ${stops.filter(s=>done.includes(s.id)).length} of ${stops.length} visited</div>
        <h2 class="display" id="day-title">${esc(day.title)}</h2><p class="day-tip muted">${esc(day.tip)}</p>
        <div class="row plan-actions">${walkButton(view())}${action('Edit day','edit-day','','tune')}${dayDate(view())}${planner.undoButton()}</div>
        <div class="row extra-actions">${action('Saved places','saved-places','','mark','plain')}<button class="btn plain" data-do="offline" data-offline>Offline options</button></div>
        ${warningsMarkup(view(),true)}
        <p class="visit-label small muted">Tap a place for details. Use ${icon('check',16)} to mark a visit.</p>
        <ol class="itinerary">${stops.map((s,i)=>itineraryRow(s,i,done)).join('')}</ol>
        <p class="small muted">Suggested times are local. Check opening hours and directions before setting out.</p>
      </section>
      ${locationMap(stops)}
    </div>
  </div>`
  $('#footer').innerHTML=`<span>Side Trips · <span id="storage-label"></span></span><div class="row">${action('Backup & restore','backup','','lock','plain')}${action('Photos & credits','gallery','','image','plain')}<a class="link" href="../#projects">All projects ${icon('go',16)}</a></div>`
  showStorage()
  paintPhone()
  mountMap(city,stops,'',done)
}
function dispatch(el) {
  const {do:key,id}=el.dataset
  const {city}=view()
  switch(key){
    case 'review-reload':return openSheet('Reload saved plans?',`<p>Reloading closes the current sample and discards changes held only in this tab. Save a private backup first if you need them.</p>
      <p id="copy-error" class="callout caution" role="alert" tabindex="-1" hidden></p>
      <div class="row">${action('Keep this tab','close','','back','soft')}${action('Save backup','backup-save','','download')}${action('Reload saved plans','reload-plans','','','danger')}</div>`)
    case 'reload-plans':return window.location.reload()
    case 'cities': return chooseCity()
    case 'city':
      $('#sheet').close()
      if(state.city!==id){state.day=0;state.city=id}
      store();render();window.scrollTo(0,0);$('[data-do="cities"]').focus({preventScroll:true});return
    case 'day':
      state.day=Number(id);store();render();$(`[data-do=day][data-id="${id}"]`).focus({preventScroll:true});return
    case 'check': {
      const open=$('#sheet').open
      checkIn(state,city,id)
      store(visited(state,city).includes(id)?'Marked as visited':'Visit undone');render()
      if(open)$('#sheet').close()
      $(`.check-in[data-id="${id}"]`)?.focus({preventScroll:true})
      return
    }
    case 'plan':
      $('#app').focus({preventScroll:true});window.scrollTo(0,0);return
    case 'map': $('#map-panel').scrollIntoView({block:'start'});$('.pin')?.focus({preventScroll:true});return
    case 'gallery':return gallery()
    case 'phrases':return phrases()
    case 'reports':return notes.show(id)
    case 'stop':return detail(id)
    case 'copy-name':{const s=getStop(city,id);return copyText(s.local||s.point.join(', '))}
    case 'copy-phrase':return copyText(getStop(city,id).say[1])
  }
}
installUI()
$('.skip').addEventListener('click',event=>{
  event.preventDefault()
  $('#app').focus()
  $('#plan').scrollIntoView({block:'start'})
})
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-do]')
  if(el)dispatch(el)
})
render()
if(recovered)store('Recovered your last edit')
