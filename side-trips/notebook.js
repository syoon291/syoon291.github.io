import { $, $$, action, icon, esc, external, openSheet } from './common/ui.js'
import { evidence, kinds, questions, stances, reportsFor, metrics, experienceSummary } from './evidence.js'
import { getStop } from './model.js'

export function notebook({view,dayIndex,customReports=()=>[],more=()=>''}){
  let key='',filter='all',scope='day'
  function selected(id='',kind='all',all=false){
    const {city,stops}=view()
    const ids=all?null:id?[id]:stops.map(s=>s.id)
    return reportsFor(evidence.concat(customReports()),city,ids,kind)
  }
  function teaser(){
    const {city,day,stops}=view()
    const group=selected()
    const tradeOffs=group.filter(s=>['mixed','caution'].includes(s.stance))
    const first=tradeOffs[0]||group.find(s=>s.kind!=='lead')
    const place=first&&stops.find(s=>first.stops.includes(s.id))
    const [title,answer]=!day.changed?questions[city.id][dayIndex()]:first?
      [place?.name||'On this route',first.summary]:
      ['What have you heard?',group.length?'There are leads for this route. Open the originals to check them.':'Add a recommendation or a practical warning to a stop. Keep its source with it.']
    return `<article class="question">
      <div class="row overline">${icon('notes',17)} Field notes</div>
      <h3>${esc(title)}</h3><p>${esc(answer)}</p>
      <button class="link" data-do="reports">${group.length?'Read the sources':'Open field notes'} ${icon('go',16)}</button>
    </article>`
  }
  const button=id=>{
    const count=selected(id).length
    return action(count?`${count} field ${count===1?'note':'notes'}`:'Field notes','reports',id,'notes','soft')
  }
  function card(record){
    const {city}=view(),r=record
    const numbers=metrics(r)
    const places=r.stops.map(id=>getStop(city,id)).filter(Boolean)
    return `<article class="evidence">
      <div class="row between"><h3 class="overline">${esc(kinds[r.kind])}</h3><span class="stance small ${r.stance==='caution'||r.stance==='unreviewed'?'watch':''}">${esc(stances[r.stance])}</span></div>
      ${r.kind==='comment'?`<p class="small muted">${r.firsthand?'Describes a personal visit':'Discussion · firsthand visit unconfirmed'}</p>`:''}
      <p class="report-text">${esc(r.summary)}</p>
      ${numbers.length?`<p class="small muted">${esc(numbers.join(' · '))}${r.shares==null?' · Shares unknown':''}</p>`:''}
      ${r.contextLikes!=null?`<p class="small muted">The whole diary has ${r.contextLikes} likes. Reactions to this reply are unknown.</p>`:''}
      <div class="byline">${external(r.url,r.source)}${r.parentUrl?' · '+external(r.parentUrl,'Original post'):''}
      <span class="small muted">${esc(r.dateLabel||'Date unknown')}${r.observed?' · Seen '+esc(r.observed):''}</span></div>
      <div class="row related">
        ${places.map(p=>`<button class="link" data-do="stop" data-id="${esc(p.id)}">${icon('pin',14)} ${esc(p.name)}</button>`).join('')}
        ${r.mine?action('Edit','edit-report',r.id,'edit','plain'):''}
      </div>
    </article>`
  }
  function show(id='',kind='all',where=id?'place':'day'){
    key=id;filter=kind;scope=where
    const {city}=view(), stop=id?getStop(city,id):null
    const all=where==='city', group=selected(where==='place'?id:'','all',all)
    const types=Object.keys(kinds).filter(k=>group.some(r=>r.kind===k))
    if(!types.includes(kind))filter='all'
    const items=filter==='all'?group:group.filter(r=>r.kind===filter)
    const headline=experienceSummary(items).text
    openSheet('Field notes',`
      <div class="filters split"><label>Show
        <select id="report-scope">
          ${stop?`<option value="place">${esc(stop.name)}</option>`:''}
          <option value="day">Day ${dayIndex()+1}</option><option value="city">All of ${esc(city.name)}</option>
        </select></label><label>Source
        <select id="report-kind"><option value="all">All sources (${group.length})</option>
          ${types.map(k=>`<option value="${k}">${esc(kinds[k])} (${group.filter(r=>r.kind===k).length})</option>`).join('')}
        </select></label></div>
      ${more(where==='place'?stop:null)}
      <div class="callout reading"><p>${headline}</p>
        <p class="small muted">Creator posts are listed separately from visitor experiences. Counts show attention to a post. Missing counts are unknown.</p>
      </div>
      ${items.length?items.map(card).join(''):'<p>Nothing is saved here yet. Check the rest of the city for other stops.</p>'}
      <p class="small muted rule">Descriptions are paraphrased. Some links open a discussion or venue page. Match the date or place to find the report. Independently check hours and service changes.</p>
      ${stop?action('Back to '+stop.name,'stop',id,'back','plain'):action('Back to the day','close','','back','plain')}`,{className:'reports'})
    $('#report-scope').value=scope
    $('#report-kind').value=filter
    for(const el of [$('#report-scope'),$('#report-kind')]){
      el.addEventListener('change',()=>{
        const target=el.id
        show(key,$('#report-kind').value,$('#report-scope').value)
        $('#'+target).focus()
      })
    }
  }
  return {show,selected,teaser,button,again:()=>show(key,filter,scope)}
}
