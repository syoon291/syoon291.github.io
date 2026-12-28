import { $, action, esc, external, notice, openSheet, fileDownload } from './common/ui.js'
import { kinds, stances, metrics } from './evidence.js'
import { addToReports, makeReport, matches, networks, importSample, readPublic, sampleFile, reviewedFile, researchText } from './signals.js'
import { link } from './social-link.js'
import { parseSources, feedLink } from './public-reader.js'

const today=()=>new Date().toISOString().slice(0,10)
const opt=(value,text,selected)=>`<option value="${esc(value)}"${value===selected?' selected':''}>${esc(text)}</option>`
const noteKinds=['creator','visitor','comment']
const choose=(data,selected)=>Object.entries(data).map(([value,label])=>opt(value,label,selected)).join('')
const sizes=(min,max,n)=>Array.from({length:max-min+1},(_,i)=>opt(i+min,i+min,n)).join('')
const counts=['likes','shares','replies','boosts','reposts']
const problem=()=>'<div class="callout caution" id="reader-issue" tabindex="-1" role="alert" hidden></div>'
function error(msg){
  const el=$('#reader-issue')
  if(!el)return
  el.textContent=msg
  el.hidden=false
  el.focus()
}
const show=(title,html)=>openSheet(title,html,{className:'reader'})
const picker=()=>`<input id="sample-file" type="file" accept=".json,.xml,.atom,application/json,application/xml,text/xml,application/atom+xml" hidden>
  <div id="import-issue" role="alert" tabindex="-1" class="small accent" hidden></div>`
function coverageOf(sample){
  const {meta,records}=sample
  if(!meta?.accounts?.length)return ''
  return `<details class="read-help"><summary>Coverage by account</summary><ul>${meta.accounts.map(id=>{
    const [platform,account]=id.split(':')
    const roots=records.filter(r=>r.platform===platform&&r.kind==='creator'&&(platform==='youtube'?r.account===account:r.account?.toLowerCase()===account.toLowerCase()))
    const comments=records.filter(r=>r.kind==='comment'&&roots.some(post=>post.url===r.parentUrl))
    const name=platform==='mastodon'?'@'+account+'@mastodon.social':account
    if(!roots.length)return '<li>'+esc(name)+' · No posts collected</li>'
    const count=platform==='youtube'&&!comments.length?'replies unavailable':meta.limits?.replies===0&&!comments.length?'no replies requested':comments.length+(comments.length===1?' reply':' replies')+' collected'
    return `<li>${esc(name)} · ${roots.length} ${roots.length===1?'post':'posts'} · ${count}</li>`
  }).join('')}</ul></details>`
}

export function createReader({view,state,store,notes,render}){
  let sample=null,selected='',active,search='',filter='all',limit=12,returnToSample=false
  const buttons=stop=>{
    selected=stop?.id||''
    return `<div class="row read-tools">
      ${action('Read accounts','read-accounts','','search','soft')}
      ${action('Add link','write-report','','add')}
      ${action('Import file','read-file','','download','plain')}
      ${state.reports.some(r=>r.city===state.city)?action('Export my research','reviewed-file','','share','plain'):''}
      ${sample?.city===state.city?action('Last sample','read-back','','list','plain'):''}
      ${picker()}
    </div>`
  }
  function accounts({accounts:list=state.accounts[state.city]||[],videos=[],posts=3,replies=2}={}){
    const {city}=view()
    show('Read accounts',`
      <p>Find tips for ${esc(city.name)} in recent posts or video titles. Check each source before saving a note.</p>
      <form class="stack" id="account-form">
        <label>Public profiles or YouTube videos
          <textarea id="profile-list" rows="4" spellcheck="false" autocorrect="off" autocapitalize="none" autocomplete="off" placeholder="One profile or video link per line" required maxlength="24000">${esc([...list,...videos].join('\n'))}</textarea>
          <small>Up to five profiles and ten video links. Use Bluesky handles, mastodon.social profiles or YouTube channel IDs starting with UC.</small>
        </label>
        <div id="channel-feeds" class="callout" hidden></div>
        <div class="split controls" id="post-limits">
          <label>Posts per account<select name="posts">${sizes(1,10,posts)}</select></label>
          <label>Replies per post<select name="replies">${sizes(0,5,replies)}</select></label>
        </div>
        <label id="profile-option"><input type="checkbox" id="keep-accounts" ${state.accounts[state.city]?'checked':''}>Remember profiles for ${esc(city.name)} on this device</label>
        <p class="small muted" id="feed-type" role="status"></p>
        ${problem()}
        <button class="btn primary wide" type="submit">Read public posts</button>
      </form>
      <div class="row">${action('Import JSON or XML','read-file','','download','soft')}${picker()}
        ${state.accounts[state.city]?action('Forget this list','forget-profiles','','','plain danger'):''}</div>
      <details class="read-help">
        <summary>Which sources can I use?</summary>
        <p>Paste a Bluesky handle, a mastodon.social profile URL or a YouTube video link. For a channel, use its UC ID or /channel/ URL. A YouTube @handle won’t work.</p>
        <p>For TikTok, X, Instagram, Facebook or a specific YouTube comment, open the post yourself and use ${action('Add link','write-report','','add','plain')}.</p>
      </details>
      ${action('Field notes','read-return','','back','plain')}`)
    const form=$('#account-form'),field=$('#profile-list'),keep=$('#keep-accounts')
    const submit=$('button[type="submit"]',form)
    function feedType(){
      $('#reader-issue').hidden=true
      let parsed
      try{parsed=parseSources(field.value)}catch{}
      const profiles=parsed?.accounts||[]
      const channels=profiles.filter(id=>id.startsWith('youtube:'))
      const postsAvailable=!parsed||profiles.length>channels.length
      const channelOnly=!postsAvailable&&!parsed?.videos.length
      $('#post-limits').hidden=!postsAvailable
      $('#profile-option').hidden=!!parsed&&!profiles.length
      const feeds=$('#channel-feeds')
      feeds.hidden=!channels.length
      feeds.innerHTML=channels.length?`<strong>YouTube channel feeds</strong>
        <p class="small">Your browser can’t read a channel directly. Open its feed, save it as XML and choose Import JSON or XML below. You can also paste individual video links.</p>
        ${channels.map(id=>external(feedLink(id),'Open XML for '+id.slice(8),'link')).join('')}`:''
      submit.hidden=channelOnly&&!keep.checked
      submit.textContent=channelOnly?'Save channel list':!postsAvailable?'Read video titles':parsed?.videos.length?'Read posts and titles':'Read public posts'
      $('#feed-type').textContent=channelOnly?'Import reads the saved file on this device.':
        'Reading sends profile or video IDs directly to each service without a login. Results stay in this tab unless you save them.'+
        (parsed?.videos.length?' YouTube provides titles only.':'')
    }
    field.addEventListener('input',feedType)
    keep.addEventListener('change',feedType)
    feedType()
    form.addEventListener('submit',async e=>{
      e.preventDefault()
      let sources
      try{sources=parseSources(field.value)}catch(err){error(err.message);return}
      const ids=sources.accounts
      const request={...sources,posts:Number(form.elements.posts.value),replies:Number(form.elements.replies.value)}
      const channelOnly=!sources.videos.length&&ids.every(id=>id.startsWith('youtube:'))
      if(ids.length&&(keep.checked||(!channelOnly&&state.accounts[city.id]))){
        if(keep.checked)state.accounts[city.id]=ids
        else delete state.accounts[city.id]
        store(channelOnly?'Channel list saved':'')
        if(channelOnly){
          accounts(request)
          return
        }
      }
      if(channelOnly)return
      active?.abort()
      const controller=new AbortController()
      active=controller
      show('Reading public posts',`<div class="callout stack" role="status"><strong>Checking public sources…</strong>
        <p>No notes will be added until you review and save a post.</p></div>
        ${action('Stop reading','read-cancel','','close')}`)
      const cancel=$('[data-do="read-cancel"]')
      const current=()=>!controller.signal.aborted&&cancel.isConnected&&$('#sheet').open&&state.city===city.id
      cancel.addEventListener('click',()=>{controller.abort();accounts(request)},{once:true})
      try{
        const result=await readPublic({...request,place:city.name},controller.signal)
        if(current())start(result,request)
      }catch(err){
        if(current()){accounts(request);error(err.message)}
      }finally{if(active===controller)active=null}
    })
  }
  window.addEventListener('pagehide',()=>{
    active?.abort()
    if($('[data-do="read-cancel"]'))$('#sheet').close()
  })
  $('#sheet').addEventListener('close',()=>{if(!$('#sheet').open)active?.abort()})
  function start(result,request){
    sample={...result,request,city:state.city}
    search='';filter='all';limit=12
    results()
  }
  function results(){
    if(!sample||sample.city!==state.city){notes.again();return}
    const {records,warnings}=sample
    const replies=records.filter(r=>r.kind==='comment').length
    const posts=records.length-replies
    const kindsInSample=noteKinds.filter(k=>records.some(r=>r.kind===k))
    const youtube=records.length&&!replies&&records.every(r=>r.platform==='youtube')
    const count=youtube?'Replies unavailable':sample.live&&sample.meta.limits?.replies===0?'Replies off':`${replies} ${replies===1?'reply':'replies'} collected`
    const totals=posts+' '+(posts===1?'post':'posts')+' · '+count
    show('Review the sample',`
      <div class="row between"><strong>${records.length?totals:'No posts collected'}</strong>${action('Field notes','read-return','','back','plain')}</div>
      <p class="small muted">${sample.live?'Public read':'Imported file · account details and dates are supplied by the file'}${sample.observed?' · '+esc(sample.observed):''}. ${youtube?'YouTube titles and channel feeds do not include comments or reaction counts.':''}</p>
      ${coverageOf(sample)}
      ${sample.live&&posts&&sample.meta?.limits?.replies&&!youtube?'<p class="small muted">This is a sample of direct public replies from other accounts. A post’s displayed count can include other replies.</p>':''}
      ${warnings.length?`<details class="read-help caution" open><summary>Check the sample</summary><ul>${warnings.map(w=>`<li>${esc(w)}</li>`).join('')}</ul></details>`:''}
      ${records.length?`<p class="small muted">Recent posts can cover any destination. Search the sample, then check the source before saving. Missing counts are unknown.</p>
        <div class="split">
          <label>Find a place or word<input type="search" id="search-posts" value="${esc(search)}" placeholder="Search all posts"></label>
          <label>Include<select id="sample-kind">${opt('all','All sources',filter)}${kindsInSample.map(k=>opt(k,kinds[k],filter)).join('')}</select></label>
        </div>
        <div id="read-count" class="small muted" role="status"></div><div id="read-rows" class="stack"></div>`:
        '<p>No usable posts came back. Try another account or add one public link.</p>'}
      <div class="row rule">${sample.request?action('Edit sources','read-edit','','search','soft'):action('Read accounts','read-accounts','','search','soft')}${action('Add link','write-report','','add')}
        ${records.length?action('Save full private sample','save-sample','','download','plain'):''}${action('Clear sample','clear-sample','','','plain danger')}</div>
      ${records.length?'<p class="small muted">The full sample includes all results, including those hidden by filters. Original excerpts and links can identify people. Keep this file private.</p>':''}`)
    if(!records.length)return
    $('#search-posts').addEventListener('input',e=>{search=e.target.value;limit=12;rows()})
    $('#sample-kind').addEventListener('change',e=>{filter=e.target.value;limit=12;rows()})
    rows()
  }
  function rows(){
    const records=sample.records,all=matches(records,search,filter)
    $('#read-count').textContent=all.length?`Showing ${Math.min(limit,all.length)} of ${all.length} matches`:'No matches. Try another spelling or clear the filters.'
    $('#read-rows').innerHTML=all.slice(0,limit).map(r=>{
      const i=records.indexOf(r),saved=state.reports.find(note=>note.url===r.url&&note.city===state.city)
      const parent=records.find(p=>p.url===r.parentUrl)
      const numbers=metrics(r),creator=r.account||parent?.account
      return `<article class="evidence">
        <div class="overline">${esc(networks[r.platform])} · ${esc(kinds[r.kind])} ${esc(r.publishedAt)}</div>
        ${creator?`<p class="small pine">${r.kind==='comment'?'On a post by ':'From '}${esc(creator)}</p>`:''}
        ${parent?`<p class="small muted">In reply to “${esc(parent.summary.slice(0,120))}${parent.summary.length>120?'…':''}”</p>`:''}
        <p>${esc(r.summary||'No excerpt. Open the link to review it.')}</p>
        ${r.description?`<details class="read-help"><summary>Description excerpt</summary><p class="small">${esc(r.description)}</p></details>`:''}
        ${numbers.length?`<p class="small muted">${esc(numbers.join(' · '))}</p>`:''}
        <div class="row between">${external(r.url,'Check source','link')}${r.parentUrl?external(r.parentUrl,'Original post','link'):''}
          ${action(saved?'Edit saved note':'Review for a stop','review-result',i,saved?'edit':'add','soft')}</div></article>`
    }).join('')+(all.length>limit?action('Show 12 more','more-posts','','down'):'')
  }
  function editor(record={},fromSample=false){
    const {city,stops}=view()
    const existing=record.mine,stop=record.stops?.[0]||selected
    returnToSample=fromSample
    const sorted=[...stops,...city.stops.filter(s=>!stops.some(a=>a.id===s.id))]
    show(existing?'Edit your note':fromSample?'Review for a stop':'Add a public link',`
      <p class="small muted">${fromSample?'Open the source and write what matters in your own words.':'Use a public post or reply from TikTok, YouTube, X, Instagram, Facebook, Bluesky or Mastodon.'} Avoid names and personal details.</p>
      ${fromSample&&!existing&&record.summary?`<div class="callout"><strong>Excerpt for review</strong><p>${esc(record.summary)}</p>${record.description?`<p class="small muted">${esc(record.description)}</p>`:''}</div>`:''}
      <form class="stack" id="note-form">
        <label>Post or reply link<input type="url" required maxlength="2048" name="url" placeholder="https://…" value="${esc(record.url)}"></label>
        ${record.url?external(record.url,'Check the original','link open-original'):''}
        <label>Attach to a stop<select name="stop" required>${opt('','Choose a place',!stop?'':stop)}${sorted.map(s=>opt(s.id,s.name,stop)).join('')}</select></label>
        <div class="split">
          <label>Source type<select name="kind">${noteKinds.map(k=>opt(k,kinds[k],record.kind)).join('')}</select></label>
          <label>Takeaway<select name="stance">${choose(stances,record.stance||'unreviewed')}</select></label>
        </div>
        <label id="parent-link">Original post link<input type="url" maxlength="2048" name="parentUrl" value="${esc(record.parentUrl)}"></label>
        <label id="direct-visit"><input type="checkbox" name="firsthand" ${record.firsthand?'checked':''}>This reply describes the writer’s own visit</label>
        <p class="small muted" id="review-context"></p>
        <label>What would you do differently?<textarea rows="4" name="summary" required maxlength="1000" placeholder="The lunch queue started before opening.">${esc(existing?record.summary:'')}</textarea></label>
        <details class="read-help" ${counts.some(k=>record[k]!=null)||record.publishedAt?'open':''}><summary>Dates and reactions</summary>
          <div class="stack">
            <p class="small muted">Enter only visible counts for this exact item. Keep boosts, reposts and shares separate.</p>
            <div class="split">
              <label>Published<input type="date" name="publishedAt" value="${esc(record.publishedAt)}"></label>
              <label>Seen on<input type="date" name="observed" value="${esc(record.observed||record.collectedAt?.slice(0,10)||(fromSample&&sample.observed)||today())}"></label>
            </div>
            <div class="split controls">${counts.map(k=>`<label>${k[0].toUpperCase()+k.slice(1)}<input inputmode="numeric" name="${k}" value="${esc(record[k])}" placeholder="Unknown" maxlength="16"></label>`).join('')}</div>
          </div>
        </details>
        ${problem()}
        <div class="row"><button type="submit" class="btn primary">Save field note</button>${action('Cancel','note-cancel','','','plain')}
        ${existing?action('Delete','remove-note',record.id,'','plain danger'):''}</div>
        ${existing?`<div class="callout caution" id="remove-step" hidden><p>Delete this note from this browser?</p><div class="row">${action('Delete note','remove-now',record.id,'','danger')}${action('Keep it','keep-note')}</div></div>`:''}
      </form>`)
    const form=$('#note-form')
    const setKind=()=>{
      const comment=form.elements.kind.value==='comment'
      $('#parent-link').hidden=!comment
      form.elements.parentUrl.required=comment
      form.elements.parentUrl.disabled=!comment
      $('#direct-visit').hidden=!comment
      form.elements.firsthand.disabled=!comment
      $('#review-context').textContent=comment?'Questions and secondhand tips can be useful too. Leave the box clear if the writer did not describe a visit.':
        form.elements.kind.value==='visitor'?'Choose Visitor report only for a person describing their own experience.':'Choose a takeaway after checking the source. Unreviewed entries stay separate.'
    }
    form.elements.kind.addEventListener('change',setKind);setKind()
    form.elements.url.addEventListener('change',()=>{
      let item
      try{item=link(form.elements.url.value.trim())}catch{return}
      if(item.parentUrl){
        form.elements.kind.value='comment';form.elements.parentUrl.value=item.parentUrl;setKind()
      }
    })
    form.addEventListener('submit',e=>{
      e.preventDefault()
      try{
        const raw=Object.fromEntries(new FormData(form))
        if(raw.kind==='comment')raw.firsthand=form.elements.firsthand.checked
        const report=makeReport(raw,city,raw.stop,existing?record.id:'note-'+crypto.randomUUID(),raw.observed)
        state.reports=addToReports(state.reports,report)
        render()
        if(fromSample)results()
        else notes.show(raw.stop)
        store('Field note saved for '+city.stops.find(s=>s.id===raw.stop).name)
      }catch(err){error(err.message)}
    })
  }
  async function importFile(input){
    const file=input.files?.[0]
    if(!file)return
    try{
      const result=await importSample(file)
      if(!input.isConnected||!$('#sheet').open)return
      start(result)
    }catch(err){
      if(!input.isConnected||!$('#sheet').open)return
      $('#import-issue').hidden=false
      $('#import-issue').textContent=err.message
      $('#import-issue').focus()
    }finally{input.value=''}
  }
  document.addEventListener('change',e=>{if(e.target.id==='sample-file')importFile(e.target)})
  document.addEventListener('click',e=>{
    const el=e.target.closest('[data-do]')
    if(!el)return
    const {do:key,id}=el.dataset
    switch(key){
      case 'read-return':return notes.again()
      case 'read-accounts':return accounts()
      case 'read-file':return $('#sample-file').click()
      case 'read-edit':return accounts(sample.request)
      case 'forget-profiles':delete state.accounts[state.city];accounts();store('Saved account list cleared');return
      case 'read-back':return results()
      case 'clear-sample':sample=null;return notes.again()
      case 'save-sample':
        try{return fileDownload('public-signals-'+state.city+'.json',researchText(sampleFile(sample)))}
        catch(err){return notice(err.message)}
      case 'reviewed-file':{
        const {city}=view()
        const payload=reviewedFile(city,state.reports)
        show('Export my research',`<p>${esc(city.name)} · ${payload.records.length} saved ${payload.records.length===1?'source':'sources'} across all days.</p>
          <p class="callout">The private JSON file includes your observations, place names, dates, counts and original links. Links can identify people. It leaves out account lists and unrelated samples.</p>
          <p class="small muted">Reopen this file with Import file in Field notes on another device.</p>
          <div class="row between">${action('Back','read-return','','back','plain')}${action('Save research file','save-research','','download','primary')}</div>`)
        $('[data-do=save-research]').addEventListener('click',()=>{
          try{fileDownload('my-research-'+city.id+'.json',researchText(payload))}
          catch(err){notice(err.message)}
        })
        return
      }
      case 'more-posts':limit+=12;rows();return
      case 'review-result':{
        const record=sample.records[Number(id)]
        const existing=state.reports.find(r=>r.city===state.city&&r.url===record.url)
        return editor(existing||record,true)
      }
      case 'write-report':return editor()
      case 'edit-report':return editor(state.reports.find(r=>r.id===id))
      case 'note-cancel':return returnToSample?results():notes.again()
      case 'remove-note':$('#remove-step').hidden=false;$('[data-do="keep-note"]').focus();return
      case 'keep-note':$('#remove-step').hidden=true;$('[data-do="remove-note"]').focus();return
      case 'remove-now':state.reports=state.reports.filter(r=>r.id!==id);store();render();if(returnToSample)results();else notes.again();return
    }
  })
  return {buttons,clear:()=>{sample=null;selected='';active?.abort()}}
}
