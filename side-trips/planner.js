import { $,action,small,icon,esc,openSheet,notice } from './common/ui.js'
import { cityFor, getStop, duration, endTime } from './model.js'
import { customStop, defaultDay, changeStops, schedule, maxPins, trimText, pinRemoval } from './route.js'
import { planSignature } from './safe-copy.js'
import { pickerMarkup,mountPicker } from './picker.js'
import { timingEditor, warningsMarkup } from './timing.js'
import { checkStop,plusDays } from './hours.js'
const clone=value=>structuredClone(value)
const errorBox='<div class="callout caution" id="plan-issue" role="alert" tabindex="-1" hidden></div>'
const sheet=(title,html)=>openSheet(title,html,{className:'planner'})
function issue(message){
  const el=$('#plan-issue')
  if(!el)return
  el.textContent=message;el.hidden=false;el.focus()
}
function control(text,key,id,symbol,disabled=false){
  return `<button class="square" data-do="${key}" data-id="${esc(id)}" title="${esc(text)}" aria-label="${esc(text)}" ${disabled?'disabled':''}>${icon(symbol)}</button>`
}
export function createPlanner({state,view,store,replacePlans,render,detail}){
  let draft,history=[],undo=null,removed=null
  const base=()=>cityFor(state.city)
  const live=()=>state.plans[state.city]
  const day=()=>draft.days[state.day]
  const preview=()=>schedule(base(),draft,state.day)
  function begin(){
    draft=clone(live());history=[]
  }
  function edit(fn){
    const before=clone(draft)
    try{
      fn()
      history.push(before)
      if(history.length>40)history.shift()
      return true
    }catch(err){draft=before;issue(err.message);return false}
  }
  function planner(focus='',pos){
    const {city,stops,overrun}=preview()
    const row=(p,i)=>`<li class="edit-row">
      <div><strong>${esc(p.name)}</strong><p class="small muted">${p.time} · ${duration(p.mins)}</p></div>
      <div class="row">
        ${control('Move '+p.name+' earlier','plan-earlier',p.id,'up',i===0)}
        ${control('Move '+p.name+' later','plan-later',p.id,'down',i===stops.length-1)}
        ${control('Remove '+p.name+' from this day','plan-remove',p.id,'minus',stops.length===1)}
      </div>
    </li>`
    const el=sheet('Edit day '+(state.day+1),`
      <div class="row between"><strong>${esc(city.name)}</strong><span class="small muted">${stops[0].time} – ${endTime(stops.at(-1))} · ${stops.length} ${stops.length===1?'stop':'stops'}</span></div>
      <div class="row between">${action('Date & timing','plan-timing','','calendar','soft')}${action('Add a stop','plan-browse','','add','plain')}</div>
      <p class="small muted">Move places with the arrows. Removing a stop keeps its notes and saved pin.</p>
      <ol class="edit-order">${stops.map(row).join('')}</ol>
      <div class="row">${action('Add a stop','plan-browse','','add','soft')}${action('Drop a pin','plan-pin','','pin')}</div>
      ${errorBox}
      ${overrun?'<p class="callout caution">This day runs past midnight. Remove a stop or shorten the plan first.</p>':''}
      ${overrun?'':warningsMarkup(preview())}
      <div class="row between rule">
        ${action('Original route','plan-reset','','route','plain')}
        ${history.length?action('Undo edit','plan-undo','','undo','plain'):''}
      </div>
      <div class="row between edit-foot">${action('Cancel','close','','','plain')}
        <button class="btn primary" data-do="plan-save" ${overrun?'disabled':''}>Save day</button></div>`)
    if(focus){
      const target=$(focus,el)
      if(target&&!target.disabled)target.focus({preventScroll:true})
      else (target?.closest('.edit-row')?.querySelector('button:not(:disabled)')||$('[data-do=plan-browse]')).focus({preventScroll:true})
    }
    if(pos!=null)el.scrollTop=pos
    const active=document.activeElement
    if(focus&&active?.closest('.edit-row')){
      const r=active.getBoundingClientRect()
      if(r.top<$('.sheet-head',el).getBoundingClientRect().bottom||r.bottom>$('.edit-foot',el).getBoundingClientRect().top)active.scrollIntoView({block:'center'})
    }
  }
  function browse(){
    const {city}=preview()
    const available=city.stops.filter(p=>!day().ids.includes(p.id))
    available.sort((a,b)=>Number(draft.saved.includes(b.id))-Number(draft.saved.includes(a.id)))
    sheet('Add a stop',`<p>Choose from ${esc(city.name)}. You can move the stop after adding it.</p>
      <div class="row">${action('Drop a pin','plan-pin','','pin','soft')}${action('Edit day','plan-return','','back','plain')}</div>
      ${errorBox}
      <div>${available.length?available.map(s=>`<button class="add-place" data-do="plan-add" data-id="${s.id}">
        <span><strong>${esc(s.name)}</strong>${draft.saved.includes(s.id)?icon('mark',16):''}
          <span class="small muted">${esc(s.type)} · ${duration(s.mins)}</span>
          <span class="small">${esc(s.note||s.intro)}</span>
          ${checkStop(s,plusDays(draft.date,state.day))?.type==='closed'?'<span class="small accent">Expected to be closed on your date</span>':''}
          </span>${icon('add')}</button>`).join(''):'<p>All the guide’s stops are in this day.</p>'}</div>`)
  }
  function pinForm(id=''){
    const {city,stops}=preview()
    const before=draft.custom.find(s=>s.id===id)
    if(!before&&draft.custom.length>=maxPins){issue('You can save up to '+maxPins+' pins per city.');return}
    sheet(before?'Edit your pin':'New pin in '+city.name,`
    <form class="stack" id="pin-form">
      <label>Place name<input name="name" required maxlength="80" value="${esc(before?.name)}" placeholder="A coffee stop"></label>
      ${pickerMarkup()}
      <label>Local name (optional)<input name="local" maxlength="100" value="${esc(before?.local)}"></label>
      <label>${before?'Default minutes here':'Minutes here'}<input type="number" min="5" max="360" inputmode="numeric" required name="mins" value="${before?.mins||30}"></label>
      ${before&&draft.days.some(d=>d.lengths[id])?'<p class="small muted">Your visit lengths in Date &amp; timing take priority over this default.</p>':''}
      <label>Note (optional)<textarea name="note" maxlength="800" rows="2">${esc(draft.notes[id])}</textarea></label>
      ${errorBox}
      <div class="row"><button class="btn primary">${before?'Save pin':'Add to day'}</button>${action('Cancel',before?'stop':'plan-return',id,'','plain')}</div>
    </form>`)
    const read=mountPicker(city,stops,before?.point)
    $('#pin-form').addEventListener('submit',e=>{
      e.preventDefault()
      const form=Object.fromEntries(new FormData(e.target))
      const ok=edit(()=>{
        const p=customStop(city,{name:form.name,local:form.local,mins:Number(form.mins),point:read(),id:before?id:'pin-'+crypto.randomUUID()})
        if(before){
          draft.custom=draft.custom.map(s=>s.id===id?p:s)
        }else{
          draft.custom.push(p)
          draft.saved.push(p.id)
          changeStops(day(),'add',p.id)
        }
        const note=trimText(form.note,800)
        if(note)draft.notes[p.id]=note
        else delete draft.notes[p.id]
        if(before&&draft.days.some((d,i)=>schedule(base(),draft,i).overrun))throw Error('Another visit would run past midnight. Shorten this stop first.')
      })
      if(!ok)return
      if(before){commit(false);detail(id)}
      else planner()
    })
  }
  function commit(close=true){
    if(preview().overrun){issue('Finish the day before midnight.');return}
    undo=close?{city:state.city,index:state.day,plan:live()}:null
    state.plans[state.city]=draft
    if(close)$('#sheet').close()
    store(close?'Changes saved for day '+(state.day+1):'');render()
    if(close){
      $('[data-do="edit-day"]')?.focus({preventScroll:true})
    }
  }
  function noteForm(id){
    const {city}=view(),s=getStop(city,id)
    sheet('Your note',`<p>${esc(s.name)}</p><form class="stack" id="place-note">
      <label>Remember for this place<textarea name="note" rows="5" maxlength="800" placeholder="What should I keep in mind?">${esc(s.note)}</textarea></label>
      <p class="small muted">This note stays with the place. Clear the text to remove it.</p>
      ${errorBox}
      <div class="row"><button class="btn primary">Save note</button>${action('Cancel','stop',id,'','plain')}</div></form>`)
    $('#place-note').addEventListener('submit',e=>{
      e.preventDefault()
      try{
        const text=trimText(e.target.elements.note.value,800)
        if(text)live().notes[id]=text
        else delete live().notes[id]
        undo=null;store();render();detail(id)
      }catch(err){issue(err.message)}
    })
  }
  const canRestorePin=()=>removed?.city===state.city&&removed.expected===planSignature(state)
  function reviewRemoval(id){
    const result=pinRemoval(state,base(),id)
    const affected=result.days.map(n=>'day '+n).join(' and ')
    const losses=[result.note?'place note':'',result.visited?'visit checkmark':''].filter(Boolean)
    sheet(result.issue?'Keep this pin for now':'Delete this pin?',`
      <h3>${esc(result.name)}</h3>
      ${result.issue?`<p class="callout caution">${esc(result.issue)}</p>`:`<p>This removes the pin from Saved places${affected?' and '+affected:''}.${losses.length?' Your '+losses.join(' and ')+(losses.length===1?' goes':' go')+' with it.':''}</p>
        <p class="small muted">To keep the pin and take it off one route, choose Edit day instead.</p>`}
      ${errorBox}
      <div class="row">${action('Keep pin','stop',id,'back','soft')}
        ${result.linked?action('Field notes','reports',id,'list'):action('Edit day','edit-day','','tune')}
        ${result.next?action('Delete pin','confirm-pin-removal',id,'','danger'):''}</div>`)
    if(!result.next)return
    const expected=planSignature(state)
    $('[data-do=confirm-pin-removal]').addEventListener('click',async()=>{
      try{
        if(state.city!==result.next.city||state.day!==result.next.day||expected!==planSignature(state))throw Error('Your plans changed. Reopen the pin to review it again.')
        removed={...await replacePlans(result.next),city:state.city,id,name:result.name}
        undo=null;draft=null;history=[]
        render();savedPlaces()
        $('[data-do=restore-pin]')?.focus({preventScroll:true})
      }catch(err){issue(err.message)}
    })
  }
  function savedPlaces(){
    const {city,stops,plan}=view()
    const places=city.stops.filter(p=>plan.saved.includes(p.id)||p.custom||p.note)
    sheet('Saved places',`<p>${esc(city.name)} · Saved stops, pins and personal notes.</p>
      ${canRestorePin()?`<div class="callout"><p>Deleted ${esc(removed.name)}. Undo before your next change or reload.</p>
        ${action('Undo deletion','restore-pin','','undo','soft')}${errorBox}</div>`:''}
      ${places.length?`<div>${places.map(s=>`<button class="add-place" data-do="stop" data-id="${s.id}">
        <span><strong>${esc(s.name)}</strong>${plan.saved.includes(s.id)?icon('mark',16):''}
          <span class="small muted">${stops.some(p=>p.id===s.id)?'In this day':esc(s.type)}${s.note?' · '+esc(s.note):''}</span></span>${icon('next')}</button>`).join('')}</div>`:
        '<p class="callout">Open a stop and press Save place, or add your own pin to the map.</p>'}
      <div class="row">${action('Drop a pin','new-pin','','pin','soft')}${action('Edit day','edit-day','','tune')}</div>`)
  }
  function placeButtons(s,i){
    const saved=live().saved.includes(s.id)
    return action(saved?'Unsave place':'Save place','save-place',s.id,'mark',saved?'soft':'plain')+
      action(s.note?'Edit note':'Add note','place-note',s.id,'edit','plain')+
      (s.custom?action('Edit pin','edit-pin',s.id,'pin','plain'):'')+
      (s.custom?action('Delete pin','remove-pin',s.id,'','plain danger'):'')+
      (i<0?action('Add to day','put-in-day',s.id,'add','soft'):'')
  }
  document.addEventListener('click',async e=>{
    const el=e.target.closest('[data-do]')
    if(!el)return
    const {do:key,id}=el.dataset
    switch(key){
      case 'edit-day':begin();return planner()
      case 'edit-timing':case 'plan-timing':{
        const direct=key==='edit-timing'
        if(direct)begin()
        return timingEditor({base:base(),index:state.day,draft,back:direct?null:()=>planner(),
          apply:result=>{edit(()=>{draft=result});if(direct)commit();else planner()}})
      }
      case 'new-pin':begin();return pinForm()
      case 'edit-pin':begin();return pinForm(id)
      case 'remove-pin':return reviewRemoval(id)
      case 'restore-pin':{
        try{
          if(!canRestorePin())throw Error('Your plans have changed since this deletion.')
          const {before,id}=removed
          await replacePlans({...before,day:state.day})
          removed=null;render();detail(id);notice('Pin restored')
        }catch(err){issue(err.message)}
        return
      }
      case 'plan-pin':return pinForm()
      case 'plan-browse':return browse()
      case 'plan-return':return planner()
      case 'plan-earlier':case 'plan-later':case 'plan-add':case 'plan-remove':case 'put-in-day':{
        if(key==='put-in-day'){begin();planner()}
        const op=key==='put-in-day'?'add':key.slice(5)
        if(!edit(()=>changeStops(day(),op,id)))return
        const target=op==='remove'?'[data-do=plan-browse]':`[data-do=plan-${op==='add'?'earlier':op}][data-id="${id}"]`
        planner(target,op==='add'?null:$('#sheet').scrollTop)
        if(op==='add')$(target)?.scrollIntoView({block:'center'})
        return
      }
      case 'plan-undo':if(history.length){draft=history.pop();planner()}return
      case 'plan-reset':edit(()=>{draft.days[state.day]=defaultDay(base(),state.day)});return planner()
      case 'plan-save':return commit()
      case 'undo-day':{
        if(undo?.city!==state.city||undo.index!==state.day)return
        // Keep newly added places even if the day's route is undone.
        live().days[state.day]=undo.plan.days[state.day]
        live().date=undo.plan.date
        undo=null;render();store('Previous route restored');return
      }
      case 'save-place':{
        const plan=live()
        if(plan.saved.includes(id))plan.saved=plan.saved.filter(s=>s!==id)
        else plan.saved.push(id)
        store();detail(id);return
      }
      case 'saved-places':return savedPlaces()
      case 'place-note':return noteForm(id)
    }
  })
  return {placeButtons,undoButton:()=>undo?.city===state.city&&undo.index===state.day?
    action('Undo day edit','undo-day','','undo','plain'):'',clear:()=>{undo=null;draft=null;history=[];removed=null}}
}
