import { $, $$, action, esc, external, icon, openSheet } from './common/ui.js'
import { duration, endTime } from './model.js'
import { displayDate, localToday, plusDays, warningsFor } from './hours.js'
import { schedule } from './route.js'
import { validDay } from './signals.js'

export function warningHeadline(items){
  const closed=items.filter(s=>s.type==='closed')
  if(closed.length===1&&closed[0].id==='zoo'&&closed[0].message.startsWith('Both the zoo'))return 'Zoo and Rokkatei café closed'
  if(closed.length===1)return closed[0].name+' closed'
  if(closed.length>1)return closed.length+' stops closed'
  if(items.length===1)return 'Check '+items[0].name
  return items.length+' stops need a check'
}
function warnings(items){
  return items.map(w=>`<div class="day-warning">
    <strong>${esc(w.name)}</strong>
    <p>${esc(w.message)} ${w.link?external(w.link,'Check hours'):''}</p>
  </div>`).join('')
}
export function warningsMarkup(route,actionable=false){
  const items=warningsFor(route)
  if(!items.length)return ''
  return `<section class="callout caution schedule-issues">
    <div class="row"><strong>${icon('warn')} ${esc(warningHeadline(items))}</strong></div>
    ${warnings(items)}
    ${actionable?action('Adjust this day','edit-day','','tune','plain'):''}
  </section>`
}
export function dayDate(route){
  const date=plusDays(route.plan.date,route.index)
  return action(date?displayDate(date,true):'Set date','edit-timing','','calendar',date?'soft':'plain')
}
const modes={regular:'Original pace',easy:'More time between stops',quick:'Shorter visits'}
export function timingEditor({base,index,draft,apply,back}){
  const current=schedule(base,draft,index)
  const d=draft.days[index]
  const date=plusDays(draft.date,index)
  const initialStart=current.stops[0].time
  const page=openSheet('Date & timing',`<form id="time-form" class="stack">
    <p class="muted">${esc(base.name)} · Day ${index+1}. Use local time in ${esc(base.country)}.${base.days.length>1?' The two days run consecutively.':''}</p>
    <div class="split">
      <label>Date for day ${index+1}<input type="date" name="date" value="${esc(date)}" min="${plusDays('2000-01-01',index)}" max="${plusDays('2099-12-30',index)}"></label>
      <label>Start time<input type="time" name="start" value="${initialStart}" required></label>
    </div>
    <div class="row between timing-shortcuts">${action('Today in '+base.name,'timing-today','','','plain')}${action('Clear dates','timing-clear','','','plain')}</div>
    <label>Pace<select name="pace">${Object.entries(modes).map(([key,name])=>`<option value="${key}" ${key===d.pace?'selected':''}>${name}</option>`).join('')}</select></label>
    <p class="small muted" id="pace-note"></p>
    <details class="minute-list"><summary>Time at each stop</summary>
      <p class="small muted">Override a visit in minutes. Leave it blank to use the selected pace.</p>
      ${current.stops.map(s=>`<label class="minute-field"><span>${esc(s.name)} <small id="arrival-${s.id}">${s.time}</small></span>
        <input name="mins-${s.id}" data-stop="${s.id}" type="number" inputmode="numeric" min="5" max="360" value="${d.lengths[s.id]??''}" placeholder="${s.mins}"></label>`).join('')}
    </details>
    <div id="time-preview" class="stack" role="status"></div>
    <p class="small muted">Timetables checked Dec 28, 2026. Special hours and weather may change. Gaps between stops are estimates.</p>
    <div class="row between edit-foot"><a class="warning-jump" href="#time-preview" id="time-jump" hidden></a>${action('Cancel','timing-back','','','plain')}
      <button class="btn primary" type="submit" id="time-save">${back?'Apply to draft':'Save timing'}</button></div>
  </form>`,{className:'planner'})
  const f=$('#time-form')
  const fields=f.elements,preview=$('#time-preview'),save=$('#time-save')
  function read(){
    const a=fields.date.value
    if(fields.date.validity.badInput||a&&(!validDay(a)||!fields.date.validity.valid))throw Error('Choose a date between 2000 and 2099 or clear the date.')
    if(!fields.start.validity.valid)throw Error('Choose a start time.')
    const result=structuredClone(draft),next=result.days[index]
    result.date=plusDays(a,-index)
    next.start=fields.start.value===initialStart?d.start:fields.start.value
    next.pace=fields.pace.value
    next.lengths={}
    for(const input of $$('[data-stop]',f)){
      if(input.validity.badInput||!input.validity.valid)throw Error('Use 5 to 360 whole minutes per stop.')
      if(input.value!=='')next.lengths[input.dataset.stop]=Number(input.value)
    }
    return result
  }
  function refresh(){
    save.disabled=true
    const jump=$('#time-jump')
    jump.hidden=true
    $('#pace-note').textContent={
      regular:'Keep the guide’s visit lengths and planned gaps.',
      easy:'Allow at least five more minutes for each transfer on the original route, with longer buffers for new walks.',
      quick:'Trim most visits by about a quarter. Keep meal and ropeway time. Your individual overrides still apply.'
    }[fields.pace.value]
    try{
      const result=read()
      const route=schedule(base,result,index)
      for(const s of route.stops){
        $('#arrival-'+s.id).textContent=s.time
        fields.namedItem('mins-'+s.id).placeholder=String(s.mins)
      }
      if(route.overrun)throw Error('The last visit would finish after midnight. Start earlier or shorten a stop.')
      const {stops}=route
      const thisDate=plusDays(result.date,index),first=stops[0],last=stops.at(-1)
      const heads=[]
      const issues=warningsFor(route)
      if(issues.length)heads.push(warningHeadline(issues))
      const extra=result.date?base.days.map((_,i)=>{
        if(i===index)return ''
        const others=warningsFor(schedule(base,result,i))
        if(others.length)heads.push(`Day ${i+1} · ${warningHeadline(others)}`)
        return `<div class="rule small"><strong>Day ${i+1} · ${displayDate(plusDays(result.date,i))}</strong>${others.length?warnings(others):''}</div>`
      }).join(''):''
      preview.innerHTML=`<div class="callout"><strong>${thisDate?displayDate(thisDate):'Any date'} · ${first.time} – ${endTime(last)}</strong>
        <p class="small">${stops.length} ${stops.length===1?'stop':'stops'} · ${duration(stops.reduce((n,s)=>n+s.mins,0))} on site</p></div>
        ${warningsMarkup(route)}${extra}`
      jump.textContent=heads.join('  ·  ')
      jump.hidden=!heads.length
      save.disabled=false
      return result
    }catch(e){preview.innerHTML=`<p class="callout caution">${esc(e.message)}</p>`}
  }
  f.addEventListener('input',refresh)
  $('#time-jump').addEventListener('click',event=>{
    event.preventDefault()
    const issue=$('.schedule-issues,.day-warning',preview)
    if(issue){issue.tabIndex=-1;issue.focus({preventScroll:true});issue.scrollIntoView({block:'center'})}
  })
  f.addEventListener('change',refresh)
  $('[data-do=timing-today]',page).addEventListener('click',()=>{fields.date.value=localToday(base);refresh()})
  $('[data-do=timing-clear]',page).addEventListener('click',()=>{fields.date.value='';refresh()})
  $('[data-do=timing-back]',page).addEventListener('click',()=>{if(back)back();else page.close()})
  f.addEventListener('submit',e=>{
    e.preventDefault()
    const v=refresh()
    if(v)apply(v)
  })
  refresh()
}
