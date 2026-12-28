import { esc, safeURL } from './common/ui.js'
import { cities, directions, duration, endTime, photo, pin, toMinutes } from './model.js'
import { kinds } from './evidence.js'
import { osmURL } from './map.js'

const text=value=>typeof value==='string'?value:''
const html=value=>esc(text(value))
const strings=values=>Array.isArray(values)?values.filter(v=>text(v).trim()):[]

// Validate before fetching anything. Never let Date roll an impossible day or
// an overlong visit into another day's calendar.
function validate(city,index,stops,date){
  if(!['Asia/Tokyo','Asia/Bangkok','Asia/Manila'].includes(city?.zone)||!text(city.id)||!text(city.name))
    throw new RangeError('Choose a city with a supported time zone.')
  if(!Number.isSafeInteger(index)||index<0||!Array.isArray(stops)||!stops.length)
    throw new RangeError('Choose a day with at least one stop.')
  if(date!==''&&(!/^\d{4}-\d{2}-\d{2}$/.test(text(date))||date.startsWith('0000')||
    !Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))
    throw new RangeError('Choose a valid date for this day.')
  const seen=new Set()
  let previous=0
  for(const stop of stops){
    if(!text(stop?.id)||!text(stop.name).trim()||seen.has(stop.id))
      throw new RangeError('Each stop needs its own name and identifier.')
    seen.add(stop.id)
    const {point,time,mins}=stop
    if(!Array.isArray(point)||point.length!==2||!Number.isFinite(point[0])||Math.abs(point[0])>90||
      !Number.isFinite(point[1])||Math.abs(point[1])>180)
      throw new RangeError('Check the map pin for each stop.')
    if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(text(time))||!Number.isSafeInteger(mins)||mins<=0)
      throw new RangeError('Give each stop a valid arrival time and length.')
    const start=toMinutes(time)
    if(start<previous)throw new RangeError('Move overlapping visits apart before saving the day.')
    previous=start+mins
    if(previous>=1440)throw new RangeError('Finish the last visit before midnight.')
  }
}

// iCalendar TEXT escaping is separate from physical line folding. Every UTF-8
// code point stays intact and the continuation space counts towards the limit.
const ical=value=>text(value).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g,'')
  .replace(/[\\;,]/g,'\\$&').replace(/\r\n|[\r\n\u0085\u2028\u2029]/g,'\\n')
const utf8=new TextEncoder()
function fold(line){
  let size=0,result=''
  for(const char of line){
    const n=utf8.encode(char).length
    if(size+n>75){result+='\r\n ';size=1}
    result+=char
    size+=n
  }
  return result
}
const stamp=ms=>new Date(ms).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z')

// Interpret the wall clock in the destination, even when the device is in
// another country. UTC event times don't depend on an installed VTIMEZONE.
function destinationClock(date,zone){
  const fmt=new Intl.DateTimeFormat('en-US',{timeZone:zone,hourCycle:'h23',
    year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'})
  function wallClock(ms){
    const p=Object.fromEntries(fmt.formatToParts(ms).map(t=>[t.type,t.value]))
    return Date.parse(`${p.year.padStart(4,'0')}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`)
  }
  return time=>{
    const wall=Date.parse(date+'T'+time+':00Z')
    const instant=wall-(wallClock(wall)-wall)
    if(wallClock(instant)!==wall)throw new RangeError('Check the local time for this date.')
    return stamp(instant)
  }
}

export function calendar({city,day,index,stops,date,alerts=[]}){
  if(!date)throw new RangeError('Choose a date before adding the day to Calendar.')
  validate(city,index,stops,date)
  const utc=destinationClock(date,city.zone),now=stamp(Date.now())
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Side Trips//Day Plan//EN','CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${ical(city.name)} · Day ${index+1}`,'X-WR-TIMEZONE:'+city.zone]
  for(const s of stops){
    // Keep the same event when the visitor changes the time or order.
    const uid=encodeURIComponent(JSON.stringify([city.id,index,date,s.id]))
    const location=strings([s.local||s.name,s.address,city.name,city.country]).join(', ')
    const detail=strings([day?.title,s.intro,s.tip,s.note,...strings(s.say),...strings(alerts)]).join('\n')
    lines.push('BEGIN:VEVENT','UID:'+uid+'@sidetrips.local','DTSTAMP:'+now,
      'DTSTART:'+utc(s.time),'DTEND:'+utc(endTime(s)),'SUMMARY:'+ical(s.name),
      'LOCATION:'+ical(location),'GEO:'+s.point.map(n=>n.toFixed(7)).join(';'),
      'URL:'+pin(s),'DESCRIPTION:'+ical(detail),'END:VEVENT')
  }
  return [...lines,'END:VCALENDAR'].map(fold).join('\r\n')+'\r\n'
}

// The catalogue is the only source of image paths. Skip missing files rather
// than leaving a remote image or a broken local reference in the handout.
async function jpeg(p){
  try{
    const response=await fetch(new URL(p.src,import.meta.url),{mode:'same-origin',redirect:'error',credentials:'omit'})
    if(!response.ok)return ''
    const bytes=new Uint8Array(await response.arrayBuffer())
    if(bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)return ''
    let data=''
    // A multiple of three ensures only the final chunk has base64 padding.
    const chunk=3*8192
    for(let i=0;i<bytes.length;i+=chunk)data+=btoa(String.fromCharCode(...bytes.subarray(i,i+chunk)))
    return 'data:image/jpeg;base64,'+data
  }catch{return ''}
}
function link(raw,label){
  const url=safeURL(text(raw))
  return url?`<a href="${esc(url)}" rel="noreferrer noopener" target="_blank">${html(label)}</a>`:''
}
function mapFigure(map){
  const prefix='data:image/png;base64,'
  if(!text(map).startsWith(prefix)||(map.length-prefix.length)%4!==0||
    !/^iVBORw0KGgoAAAANSUhEUg[A-Za-z0-9+/]{64,}={0,2}$/.test(map.slice(prefix.length)))return ''
  return `<figure class="map"><img src="${map}" alt="Stop locations numbered in visiting order">
    <figcaption>Dots show stop order only.<br>${link(osmURL,'© OpenStreetMap contributors')} · ${link('https://opendatacommons.org/licenses/odbl/1-0/','ODbL 1.0')}</figcaption></figure>`
}
function photograph(p,src){
  if(!src)return '<p class="small">Photo unavailable in this copy.</p>'
  return `<figure class="photo"><img src="${src}" alt="${html(p.alt)}">
    <figcaption>${link(p.url,p.title)}<br>${html(p.author)} · ${link(p.licenseUrl,p.license)}</figcaption></figure>`
}
function phrase(s,city){
  if(!Array.isArray(s.say)||!text(s.say[1]))return ''
  const [meaning,local,sound]=s.say
  return `<div class="phrase"><p>${html(meaning)}</p>
    <strong lang="${html(city.lang)}">${html(local)}</strong>
    ${sound?`<p class="sound">${html(sound)}</p>`:''}</div>`
}
function place(s,n,city,visited,pic){
  const source=Array.isArray(s.source)?link(s.source[1],s.source[0]||'Source'):''
  return `<article id="stop-${n}">
    <div class="row"><span class="num">${n}</span><strong>${html(s.time)}–${endTime(s)}</strong>
      <span>${duration(s.mins)}</span>${visited?'<b>Visited</b>':''}<a href="#route">All stops ↑</a></div>
    <div class="details"><div>
      <h2>${html(s.name)}</h2>
      ${s.local?`<p class="local" lang="${html(city.lang)}">${html(s.local)}</p>`:''}
      ${s.address?`<p>${html(s.address)}</p>`:''}
      <div class="small">${esc(s.point.join(', '))}</div>
      ${s.intro?`<p>${html(s.intro)}</p>`:''}
      ${s.tip?`<p><b>Tip</b> ${html(s.tip)}</p>`:''}
      ${s.note?`<p class="note"><b>Note</b> ${html(s.note)}</p>`:''}
      ${phrase(s,city)}
      <div class="links">${link(pin(s),'Map pin')} ${source}</div>
    </div>${pic}</div>
  </article>`
}

// Only public source links and the selected observations belong here. Keep
// account lists, author fields, tracking parameters and engagement data out.
function reportSource(r){
  const href=safeURL(text(r.url))
  if(!href)return ''
  const url=new URL(href)
  const domain=url.hostname.replace(/^www\./,'')
  if(r.mine||/@|%40/i.test(url.pathname))return esc(domain)
  url.hash=''
  const video=url.searchParams.get('v')
  url.search=''
  if(domain==='youtube.com'&&/^[\w-]{11}$/.test(video))url.searchParams.set('v',video)
  return link(url.href,domain)
}
function fieldNotes(reports,city,stops){
  const items=[]
  for(const r of Array.isArray(reports)?reports:[]){
    if(r?.city!==city.id||!Array.isArray(r.stops)||!text(r.summary).trim()||!Object.hasOwn(kinds,r.kind))continue
    const refs=stops.flatMap((s,i)=>r.stops.includes(s.id)?[`<a href="#stop-${i+1}">${i+1}</a>`]:[])
    if(!refs.length)continue
    const label=r.stance==='unreviewed'&&r.kind!=='lead'?'Unverified · '+kinds[r.kind]:kinds[r.kind]
    const source=reportSource(r)
    items.push(`<li><div class="meta">${refs.length===1?'Stop':'Stops'} ${refs.join(', ')} · ${html(label)}
      · ${html(r.dateLabel||'Date unknown')}${source?' · '+source:''}</div>${html(r.summary)}</li>`)
  }
  return items.length?`<section id="notes"><h2>Field notes</h2>
    <p class="small">These reports describe individual visits or posts. Check current hours and conditions.</p>
    <ul>${items.join('')}</ul><a href="#route">All stops ↑</a></section>`:''
}

export async function makePocket({city,day,index,stops,date='',reports=[],done=[],alerts=[],mapImage=''}){
  validate(city,index,stops,date)
  const visited=new Set(strings(done)),warnings=strings(alerts)
  const title=`${html(city.name)} · Day ${index+1}`
  const original=cities.find(c=>c.id===city.id)?.days[index]
  const changed=original&&(original.stops.length!==stops.length||stops.some((s,i)=>s.id!==original.stops[i]))
  const tip=changed&&day?.tip===original.tip?'':text(day?.tip)
  const when=date?`<time datetime="${date}">${new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',dateStyle:'full'}).format(new Date(date))}</time>`:''
  const notes=fieldNotes(reports,city,stops)
  const map=mapFigure(mapImage)
  const route=stops.map((s,i)=>`<li><a href="#stop-${i+1}"><span class="num">${i+1}</span>
    <time>${s.time}</time><span>${html(s.name)}${visited.has(s.id)?' <b role="img" aria-label="Visited">✓</b>':''}</span></a></li>`).join('')
  const walks=directions(stops).map(r=>link(r.url,stops.length===1?'Open Google Maps':`Walk ${r.start}–${r.end} in Google Maps`)).join(' ')
  const included=new Set()
  const pictures=await Promise.all(stops.map(async s=>{
    const p=photo(s.photo)
    if(p?.city!==city.id||included.has(p.id))return null
    included.add(p.id)
    return {p,src:await jpeg(p)}
  }))
  const stopsHTML=stops.map((s,i)=>{
    const pic=pictures[i]
    return place(s,i+1,city,visited.has(s.id),pic?photograph(pic.p,pic.src):'')
  })
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; img-src data:; style-src 'unsafe-inline'">
<meta name="referrer" content="no-referrer">
<meta http-equiv="x-dns-prefetch-control" content="off">
<title>${title} · Side Trips</title>
<style>${styles}</style></head>
<body><main>
<header id="route"><div class="mast"><strong>Side Trips</strong><span>Day ${index+1}</span>${when}</div>
<h1>${html(city.name)} <span lang="${html(city.lang)}">${html(city.local)}</span></h1>
<h2>${html(day?.title)}</h2>
<p class="small">${html(stops[0].time)}–${endTime(stops.at(-1))} local time · ${html(city.zone)}</p>
${tip?`<p>${html(tip)}</p>`:''}
${warnings.length?`<aside><b>Before you go</b>${warnings.map(w=>`<p>${html(w)}</p>`).join('')}</aside>`:''}</header>
<div class="overview">
<nav aria-label="Today’s route"><ol>${route}</ol>
<div class="links">${notes?'<a href="#notes">Field notes ↓</a>':''}${walks}</div>
<p class="small">The guide works offline. Google Maps and sources need a connection.</p></nav>
${map}</div>
${stopsHTML.join('\n')}
${notes}
<footer>Side Trips · ${title}${pictures.some(pic=>pic?.src)?' · Unedited photos from Wikimedia Commons':''}</footer>
</main></body></html>`
}

const styles=`
:root{color-scheme:light dark;--paper:#f6f4ed;--ink:#1d241f;--muted:#505950;--pine:#164e43;--accent:#993a20;--line:#d8d9ce;--tint:#e6eee5;--peach:#f7e2d7;
  font:16px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:var(--ink);background:var(--paper);font-variant-numeric:tabular-nums}
@media screen and (prefers-color-scheme:dark){
  :root{--paper:#161b19;--ink:#f6f2e9;--muted:#c1cbc4;--pine:#9ddbc6;--accent:#ffa889;--line:#46554c;--tint:#253e35;--peach:#442d27}
}
@media(prefers-contrast:more){:root{--muted:var(--ink);--line:var(--ink)}}
*{box-sizing:border-box}
body,ol,ul,h1,h2,figure,p{margin:0;padding:0}
body{overflow-wrap:anywhere}
main{max-width:60rem;margin:auto;padding:clamp(1rem,4vw,3rem)}
a{color:var(--pine);text-underline-offset:.2em}
a:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
h1,h2{line-height:1.14;text-wrap:balance;letter-spacing:-.025em}
h1{font:600 clamp(2.6rem,7vw,4.8rem)/1.05 'Iowan Old Style',Palatino,Georgia,serif;letter-spacing:-.04em;margin:1.2rem 0 .5rem}
h1 span{font:500 1.4rem/1.4 system-ui,sans-serif;letter-spacing:.02em;color:var(--pine)}
h2{font-size:clamp(1.4rem,3vw,1.9rem)}
p{margin:.45em 0;max-width:65ch}
.small,figcaption,footer,.meta{font-size:.89rem;color:var(--muted);line-height:1.45}
.mast,.row,.links{display:flex;flex-wrap:wrap;align-items:center;gap:.3rem 1rem;font-weight:600;font-size:.93rem}
.mast{border-bottom:2px solid var(--pine);color:var(--pine);padding-bottom:.75rem}
.mast strong{margin-right:auto;font:700 1.35rem Georgia,serif;letter-spacing:-.04em}
.row{color:var(--pine);margin-bottom:.6rem}
.row a{margin-left:auto}
.row b,.mast span,b{color:var(--accent)}
.links a,.row a,section>a{display:inline-flex;align-items:center;min-height:44px}
.overview,.details{display:grid;gap:1.25rem;align-items:start;grid-template-columns:minmax(0,1fr)}
.overview{margin:1rem 0 2rem}
ol,ul{list-style:none}
nav li{border-bottom:1px solid var(--line)}
nav a[href^="#stop"]{display:grid;grid-template-columns:auto auto minmax(0,1fr);align-items:center;gap:.75rem;padding:.5rem 0;min-height:48px;
  font-weight:620;text-decoration:none}
nav a:hover span:last-child{text-decoration:underline}
.num{display:inline-grid;place-items:center;min-width:1.9rem;height:1.9rem;border-radius:50%;color:var(--paper);background:var(--pine);font-weight:700}
img{display:block;width:100%;border-radius:10px}
figcaption{margin-top:.5rem;font-size:.82rem}
article,section{border-top:1px solid var(--pine);padding:1.25rem 0}
.local{font-size:1.17rem;color:var(--pine);margin:.2rem 0}
.note{white-space:pre-wrap}
.phrase,aside{padding:.5rem 1rem;margin-top:.9rem;border-left:3px solid var(--pine);background:var(--tint)}
aside{border-color:var(--accent);background:var(--peach)}
.phrase p{margin:.15rem 0}
.phrase strong{display:block;font-size:1.32rem;line-height:1.45;color:var(--pine)}
.sound{color:var(--muted);font-style:italic}
section li{padding:.75rem 0;border-top:1px solid var(--line)}
.meta{margin-bottom:.3rem}
.meta a{display:inline-block;text-align:center;min-width:36px;min-height:36px;padding:.5rem .18rem}
footer{border-top:2px solid var(--pine);padding-top:.8rem}
@media(min-width:44rem){
  .overview:has(figure){grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
  .details:has(figure){grid-template-columns:minmax(0,1fr) minmax(0,.55fr)}
}
@page{margin:13mm}
@media print{
  :root{color-scheme:light;--paper:white;--ink:black;--muted:#303733;--line:#a5ada5;font-size:10.5pt;line-height:1.33}
  main{max-width:none;padding:0}
  h1{font-size:2.5rem;margin:.65rem 0}
  h2{font-size:1.45rem}
  .overview:has(figure){grid-template-columns:minmax(0,1.3fr) minmax(0,1fr)}
  .details:has(figure){grid-template-columns:minmax(0,1fr) minmax(0,.45fr)}
  .overview,article,section li,figure,.phrase,aside{break-inside:avoid}
  h2,.row,header{break-after:avoid}
  article,section{padding:.75rem 0}
  .num{background:none;color:var(--pine);border:1px solid}
  .links,.row a,section>a,nav p{display:none}
  .meta a{padding:0;min-height:0;min-width:0}
  nav a[href^="#stop"]{min-height:0;padding:.25rem 0}
  .phrase,aside{padding:.2rem .8rem}
  a{color:inherit;text-decoration:none}
}`
