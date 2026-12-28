import { $, action, esc, icon, openSheet, fileDownload, notice } from './common/ui.js'
import { cities } from './model.js'
import { makePocket,calendar } from './pocket.js'
import { pocketMap } from './map.js'
import { plusDays,displayDate } from './hours.js'
import { backupText,loadBackup,dayCopy,inventory,planSignature } from './safe-copy.js'

const sheet=(title,html)=>openSheet(title,html,{className:'copies'})
const noun=(n,name)=>n+' '+name+(n===1?'':'s')
const alertBox='<p id="copy-error" class="callout caution" role="alert" tabindex="-1" hidden></p>'
function shareable(name,data,type){
  try {
    const file=new File([data],name,{type})
    return navigator.share&&navigator.canShare?.({files:[file]})?file:null
  }catch{return null}
}
async function sendFile(file){
  try {await navigator.share({files:[file]})}
  catch(error){if(error.name!=='AbortError')notice('This device can’t share that file. Use the saved copy in Downloads.')}
}
function offerShare(target,name,data,type,label){
  const box=$(target)
  box.replaceChildren()
  const file=shareable(name,data,type)
  if(!file)return
  box.innerHTML=action(label,'share-copy','','share','soft')
  $('button',box).addEventListener('click',()=>sendFile(file))
}
const privateName=()=> 'side-trips-private-'+new Date().toISOString().slice(0,10)+'.json'
function problem(message){
  const err=$('#copy-error')
  if(err){err.hidden=false;err.textContent=message;err.focus()}
}
const nouns={visits:'Visited places',pins:'Custom pins',saved:'Saved places',notes:'Place notes',reports:'Your field notes',accounts:'Saved accounts',dates:'Cities with dates'}
function comparison(current,next){
  const before=inventory(current),after=inventory(next)
  return `<table class="backup-table"><caption>What will change</caption><thead><tr><th>All cities</th><th>Here</th><th>File</th></tr></thead>
    <tbody>${Object.entries(nouns).map(([k,label])=>`<tr><th scope="row">${label}</th><td>${before[k]}</td><td>${after[k]}</td></tr>`).join('')}</tbody></table>`
}
export function createCopies({state,replacePlans,damagedText=()=>null,view,render,notes,reset}){
  let undo=null
  function take(){
    const {city,index,stops,plan,day}=view()
    const date=plusDays(plan.date,index)
    const own=stops.filter(s=>s.custom).length
    sheet('Take this day with you',`
      <div><div class="overline">${esc(city.name)} · Day ${index+1} ${date?'· '+displayDate(date):''}</div>
        <h3 class="display">${esc(day.title)}</h3></div>
      <p>Save one web page with a numbered map, stop times, photos, phrases and sources. Open it in a browser to read or print it offline.</p>
      ${own?`<p class="callout caution">${own===1?'One custom pin is':own+' custom pins are'} in this day. The names and exact coordinates will be in both files.</p>`:''}
      <label><input type="checkbox" id="copy-private">Include my notes and visit history</label>
      <p class="small muted privacy-tip">${icon('lock',16)} Private notes and checkmarks stay out by default. Only the offline guide can include field notes and checkmarks.</p>
      <button class="btn primary" data-do="save-day">${icon('download')} Save offline guide</button>
      <p class="small muted" id="html-saved" role="status">Open the saved HTML file in a browser or send a copy to a friend. Only external links need internet.</p>
      <div id="share-guide" class="file-action"></div>
      ${alertBox}
      <div class="rule stack">
        <h3>Add to your calendar</h3>
        <p class="small muted">${date?'Save one calendar event per stop. Your calendar converts the times from '+esc(city.name)+' to its display time zone.':'Set a day first. The calendar file will use local times in '+esc(city.name)+'.'}</p>
        ${date?action('Save calendar file','calendar-day','','calendar'):action('Set date','edit-timing','','calendar')}<p class="small pine" id="calendar-saved" role="status" hidden></p><div id="share-calendar" class="file-action"></div></div>
      <div class="rule row between"><strong>All cities</strong>${action('Backup & restore','backup','','lock','plain')}</div>`)
    $('#copy-private').addEventListener('change',()=>{
      $('#share-guide').replaceChildren()
      $('#share-calendar').replaceChildren()
      $('#html-saved').textContent='Save again to use this choice. Earlier downloads are unchanged.'
    })
  }
  async function exportDay(button){
    const web=button.dataset.do==='save-day'
    const privacy=$('#copy-private')
    if(privacy.disabled)return
    const includePrivate=privacy.checked
    const other=$(web?'[data-do="calendar-day"]':'[data-do="save-day"]')
    const data=dayCopy(view(),notes.selected(),includePrivate)
    const stem=`side-trips-${data.city.id}-day-${data.index+1}${data.date?'-'+data.date:''}`
    const old=button.innerHTML
    const current=()=>button.isConnected&&$('#sheet').open
    $('#copy-error').hidden=true
    button.disabled=true
    privacy.disabled=true
    if(other)other.disabled=true
    button.textContent=web?'Drawing your map…':'Making events…'
    try{
      if(web){
        const mapImage=await pocketMap(data.city,data.stops)
        const doc=await makePocket({...data,mapImage})
        if(!current())return
        fileDownload(stem+'.html',doc,'text/html;charset=utf-8')
        offerShare('#share-guide',stem+'.html',doc,'text/html',includePrivate?'Share guide with private notes':'Share saved guide')
      }else{
        const events=calendar(data)
        fileDownload(stem+'.ics',events,'text/calendar;charset=utf-8')
        offerShare('#share-calendar',stem+'.ics',events,'text/calendar','Share calendar file')
      }
      const result=$(web?'#html-saved':'#calendar-saved')
      result.hidden=false
      result.className='small pine'
      result.textContent=web?'Open the HTML file in Downloads to read or print it.':'Open the .ics file to review the events.'
    }catch(error){if(current())problem(error.message)}
    finally{
      if(current()){
        button.disabled=false
        button.innerHTML=old
        privacy.disabled=false
        if(other)other.disabled=false
      }
    }
  }
  function canUndo(){return undo&&planSignature(state)===undo.expected}
  function recoveryWarning(){
    if(damagedText()===null)return ''
    return `<div class="callout caution stack">
      <strong>The stored plans can’t be read.</strong>
      <p>These counts reflect this tab only. Replacing plans overwrites the unreadable data. Undo brings back this tab’s plans only.</p>
      ${action('Save original private text','backup-original','','download')}
    </div>`
  }
  function backup(){
    const counts=inventory(state)
    sheet('Backup & restore',`
      ${recoveryWarning()}
      <div class="callout"><strong>${icon('lock')} Keep this file private</strong>
        <p>It contains all cities, custom pins, route dates, visits, personal notes and saved accounts. It is readable text. Temporary post samples stay out.</p></div>
      <p class="small muted">${noun(counts.pins,'custom pin')} · ${noun(counts.notes,'place note')} · ${noun(counts.reports,'personal field note')} · ${noun(counts.accounts,'saved account')}</p>
      ${action('Save private backup','backup-save','','download','primary')}
      ${shareable(privateName(),'{}','application/json')?action('Send private backup','backup-share','','share'):''}
      <p class="small muted">Moving to a phone? Transfer the saved JSON with AirDrop or Files. Open Side Trips from the Home Screen and choose the backup below. There is no automatic sync.</p>
      <div class="rule stack">
        <p>Choose an existing Side Trips JSON backup. You’ll see what changes before you replace anything.</p>
        ${action('Choose backup','backup-choose','','undo')}
        <input type="file" accept=".json,application/json" id="backup-file" hidden>
        ${alertBox}
        ${canUndo()?action('Undo last restore','backup-undo','','undo','soft'):''}
      </div>
      ${action('Back to this day','take','','back','plain')}`)
    $('#backup-file').addEventListener('change',async event=>{
      const el=event.currentTarget,file=el.files[0]
      if(!file)return
      el.value=''
      try{
        const result=await loadBackup(file)
        if(!el.isConnected||!$('#sheet').open)return
        preview(result,file.name)
      }catch(error){if(el.isConnected)problem(error.message)}
    })
  }
  function preview({state:next,savedAt},name){
    const loc=cities.find(c=>c.id===next.city)
    const expected=planSignature(state)
    sheet('Review backup',`
      <div><strong>${esc(name)}</strong><p class="small muted">Saved ${esc(new Date(savedAt).toLocaleString())}</p></div>
      ${recoveryWarning()}
      ${comparison(state,next)}
      <p>Resume in ${esc(loc.name)} on day ${next.day+1}. This replaces the routes, dates, accounts and notes in this browser for every city. Unsaved post samples will close.</p>
      ${action('Save current plans first','backup-save','','download','soft')}
      ${alertBox}
      <div class="row between">${action('Cancel','backup','','','plain')}${action('Replace my plans','backup-replace','','','primary')}</div>`)
    $('[data-do=backup-replace]').addEventListener('click',async()=>{
      if(planSignature(state)!==expected){problem('Your plans have changed. Choose the file again to review them.');return}
      try{
        undo=await replacePlans(next,{recover:true});reset();render()
        sheet('Plans restored',`<p>Open ${esc(loc.name)} or undo this restore before you make another edit or reload the page.</p>
          ${action('Open '+loc.name,'close','','go','primary')}${action('Undo restore','backup-undo','','undo')}${alertBox}`)
      }catch(error){problem(error.message)}
    })
  }
  document.addEventListener('click',async e=>{
    const button=e.target.closest('[data-do]')
    if(!button)return
    switch(button.dataset.do){
      case 'take':return take()
      case 'save-day':case 'calendar-day':return exportDay(button)
      case 'backup':return backup()
      case 'backup-choose':return $('#backup-file').click()
      case 'backup-original':
        if(damagedText()!==null)fileDownload('side-trips-private-original.txt',damagedText(),'text/plain;charset=utf-8')
        return
      case 'backup-save':
        try{
          fileDownload(privateName(),backupText(state))
          notice('Keep the saved JSON file private.')
        }catch(error){problem(error.message)}
        return
      case 'backup-share':{
        try{
          const file=shareable(privateName(),backupText(state),'application/json')
          if(file)return sendFile(file)
          problem('Save a private backup and move the file from Downloads.')
        }catch(error){problem(error.message)}
        return
      }
      case 'backup-undo':{
        try{
          if(!canUndo())throw Error('Plans have changed since the last restore.')
          await replacePlans(undo.before);undo=null;reset();render();$('#sheet').close()
          notice('Your previous plans are back.')
        }catch(error){problem(error.message)}
      }
    }
  })
}
