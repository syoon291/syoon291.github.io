import { $, action, small, esc, icon, external, openSheet, notice } from './common/ui.js'
import { directions, duration, endTime, checkIn, photo } from './model.js'
import { warningsFor, displayDate, plusDays } from './hours.js'

export function walkProgress({stops,done=[]}){
  const remaining=stops.filter(p=>!done.includes(p.id))
  return {remaining,first:remaining[0]?.id||'',total:stops.length,visited:stops.length-remaining.length}
}
export function walkHere(s){
  const query=new URLSearchParams({api:'1',destination:s.point.join(','),travelmode:'walking'})
  return 'https://www.google.com/maps/dir/?'+query
}
export function lengthLabel(m){
  if(m<50)return 'Under 50 m'
  if(m<1000)return Math.round(m/10)*10+' m'
  return (m/1000).toFixed(1)+' km'
}
export function walkButton(route){
  const {visited,total}=walkProgress(route)
  return action(visited===total?'Review day':visited?'Continue day':'Start day','walk','','route','primary')
}
function placeCard(s,city){
  const name=s.local||s.name
  return `<div class="row between show-name">
    <p lang="${s.local?city.lang:'en'}">${esc(name)}</p>
    ${small(s.local?'Copy the local name':'Copy coordinates','copy-name',s.id,'copy')}
  </div>
  <p class="small muted">${esc(s.address||s.point.join(', '))}</p>`
}
function nextLeg(route,i,alerts){
  const {stops,legs}=route
  const from=stops[i],to=stops[i+1]
  if(!to)return ''
  const leg=legs[i],warning=alerts.find(w=>w.id===to.id)
  const gap=duration(leg.gap)
  return `<section class="walk-next rule">
    <div class="overline">Next · ${to.time}</div>
    <h3>${esc(to.name)}</h3>
    <p class="muted small">${lengthLabel(leg.distance)} in a straight line. The plan leaves ${gap} between stops, including breaks.</p>
    ${warning?`<p class="accent">${icon('warn',16)} ${esc(warning.message)}</p>`:''}
    ${external(directions([from,to])[0].url,'Directions to the next stop','link')}
  </section>`
}
export function createWalk({view,state,store,render,phraseBlock}){
  function finish(){
    const route=view(),{remaining,total,visited}=walkProgress(route)
    const {city,index,stops}=route
    const next=city.days[index+1]
    const title=remaining.length?'End of the route':'Day '+(index+1)+' complete'
    const buttons=stops.map((s,i)=>`<button class="add-place" data-do="walk-to" data-id="${esc(s.id)}">
      <span><strong>${i+1}. ${esc(s.name)}</strong><span class="small muted">${s.time} · ${route.done.includes(s.id)?'Visited':'Still open in your plan'}</span></span>${icon('next')}</button>`)
    openSheet(title,`<div class="overline">${esc(city.name)} · ${visited} of ${total} visited</div>
      ${remaining.length?`<p>${remaining.length===1?'One place is':'Some places are'} still unchecked. Return to a stop or leave it for another day.</p>${action('Back to '+remaining[0].name,'walk-to',remaining[0].id,'back','primary')}`:
      '<p>All the stops are checked off. Select one below to revisit it or undo the visit.</p>'}
      <div>${buttons.join('')}</div>
      <div class="row between">${action('Back to plan','close','','list')}${next?action('See day '+(index+2),'walk-next-day','','go','primary'):''}</div>`,{className:'walking'})
  }
  function step(id){
    const route=view()
    const {city,stops,index,done,plan}=route
    const i=stops.findIndex(s=>s.id===id)
    if(i<0){finish();return}
    const s=stops[i],next=stops[i+1],prev=stops[i-1]
    const visited=done.includes(id)
    const alerts=warningsFor(route),warning=alerts.find(w=>w.id===id)
    const label=displayDate(plusDays(plan.date,index),true)
    const p=photo(s.photo)
    const legend=`Day ${index+1} · Stop ${i+1} of ${stops.length}${label?' · '+label:''}`
    const sheet=openSheet(legend,`
      <article class="walk-card">
        <div class="row between"><p class="overline">${s.time} – ${endTime(s)} · ${esc(s.type)}</p>
          ${visited?`<span class="small pine">${icon('check',16)} Visited</span>`:''}</div>
        <h3 class="display" id="walk-place" tabindex="-1">${esc(s.name)}</h3>
        ${s.local&&s.local!==s.name?`<p class="walk-local" lang="${city.lang}">${esc(s.local)}</p>`:''}
        ${warning?`<p class="callout caution">${icon('warn')} ${esc(warning.message)} ${warning.link?external(warning.link,'Check hours'):''}</p>`:''}
        ${s.note?`<p class="owner-note">${esc(s.note)}</p>`:''}
        <p>${esc(s.intro)}</p>
        <div class="row walk-actions">${external(walkHere(s),'Walk here','btn soft')}${action('Place card','walk-card',s.id,'pin','plain')}</div>
        ${p?`<figure><img src="${esc(p.src)}" alt="${esc(p.alt)}" class="wide-photo cropped"><figcaption class="small">${external(p.url,p.author)} · ${external(p.licenseUrl,p.license)}</figcaption></figure>`:''}
        <p class="tip">${esc(s.tip)}</p>
        ${phraseBlock(s,city)}
      </article>
      ${nextLeg(route,i,alerts)}
      <div class="row between walk-nav">
        ${prev?action('Previous','walk-to',prev.id,'back','plain'):action('Plan','close','','list','plain')}
        ${visited?action('Undo visit','walk-mark',id,'undo','plain'):''}
      </div>
      <div class="walk-foot">${visited?action(next?'Next stop':'Day summary','walk-to',next?.id||'','go','primary wide'):
        action(next?'Skip':'End here','walk-to',next?.id||'','','plain')+action(next?'Visited · next stop':'Visited · summary','walk-mark',id,'check','primary')}</div>`,{className:'walking'})
    $('#walk-place',sheet).focus({preventScroll:true})
  }
  document.addEventListener('click',e=>{
    const el=e.target.closest('[data-do]')
    if(!el||!el.dataset.do.startsWith('walk'))return
    const {do:key,id}=el.dataset
    const route=view()
    const {city,stops,done}=route
    const i=stops.findIndex(s=>s.id===id),s=stops[i]
    switch(key){
      case 'walk':return step(walkProgress(route).first)
      case 'walk-to':return step(id)
      case 'walk-card':
        if(!s)return
        return openSheet(s.name,`<div class="walk-address">
          ${placeCard(s,city)}
          ${s.say?phraseBlock(s,city):''}
          </div>${action('Back to the stop','walk-to',id,'back','soft')}`,{className:'walking'})
      case 'walk-mark':{
        if(!s)return
        const undoing=done.includes(id)
        checkIn(state,city,id)
        store()
        render()
        step(undoing?id:stops[i+1]?.id)
        return
      }
      case 'walk-next-day':
        if(city.days[state.day+1]){
          $('#sheet').close()
          state.day++;store();render()
          $('#plan').focus()
        }
        return
    }
  })
}
