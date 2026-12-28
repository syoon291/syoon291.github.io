import { link } from './social-link.js'
import { stances } from './evidence.js'
import { parseAccounts, collectPublic, youtubeFeed } from './public-reader.js'
export { parseAccounts }
const metricKeys=['likes','shares','replies','boosts','reposts']
export const networks={tiktok:'TikTok',youtube:'YouTube',x:'X',facebook:'Facebook',instagram:'Instagram',mastodon:'Mastodon',bluesky:'Bluesky'}
const plain=(raw,max=1000)=>{
  if(raw==null)return ''
  if(typeof raw!=='string')throw Error('Use plain text.')
  const str=raw.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\s]+/gu,' ').trim()
  if([...str].length>max)throw Error(`Use up to ${max} characters.`)
  return str
}
export function validDay(day){
  return typeof day==='string'&&/^\d{4}-\d\d-\d\d$/.test(day)&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day
}
export function cleanMetric(val){
  if(val==null||val==='')return null
  if(!['number','string'].includes(typeof val)||!/^\d+$/.test(String(val))||!Number.isSafeInteger(Number(val)))throw Error('Use a whole number for each visible count. Leave unknown values blank.')
  return Number(val)
}
export function normalizeSignal(input){
  const raw=typeof input==='string'?{url:input}:input
  if(!raw||typeof raw!=='object')throw Error('Choose a link or a review record.')
  const {url,platform,parentUrl:inferred}=link(raw.url)
  if(raw.platform!=null&&raw.platform!==platform)throw Error('Platform and link disagree.')
  const kind=raw.kind===undefined?(inferred?'comment':'creator'):raw.kind
  if(!['creator','visitor','comment'].includes(kind))throw Error('Choose creator, visitor or comment.')
  const stance=raw.stance===undefined?'unreviewed':raw.stance
  if(typeof stance!=='string'||!Object.hasOwn(stances,stance))throw Error('Choose a valid observation.')
  const summary=plain(raw.summary)
  if(stance!=='unreviewed'&&!summary)throw Error('Describe the observation before choosing a takeaway.')
  if(raw.firsthand!==undefined&&(kind==='creator'||typeof raw.firsthand!=='boolean'))throw Error('Only a visitor or a reply can describe a personal visit.')
  if(inferred&&kind!=='comment')throw Error('This link goes to a reply. Choose Comment and keep the original post.')
  let parentUrl
  if(kind==='comment'){
    const supplied=raw.parentUrl===undefined?inferred:raw.parentUrl
    if(!supplied)throw Error('A direct comment needs the original post link too.')
    const parent=link(supplied)
    if(platform!==parent.platform||url===parent.url||parent.parentUrl)throw Error('Use distinct comment and original links on the same service.')
    if(inferred&&inferred!==parent.url)throw Error('The comment does not belong to that post. Check the original link.')
    parentUrl=parent.url
    if(platform==='youtube'&&!inferred)throw Error('Choose a YouTube comment link with a comment identifier.')
  }
  if(raw.parentUrl&&kind!=='comment')throw Error('Use Comment to keep a parent link.')
  const fullDate=raw.publishedAt??''
  const publishedAt=typeof fullDate==='string'?fullDate.slice(0,10):''
  if(fullDate!==''&&(!validDay(publishedAt)||!Number.isFinite(Date.parse(fullDate))||
    !/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d))?$/.test(fullDate)))throw Error('Choose a real publication date or leave it blank.')
  return {url,platform,kind,parentUrl,summary,publishedAt,stance,
    ...(raw.firsthand!==undefined?{firsthand:raw.firsthand}:{}),
    ...Object.fromEntries(metricKeys.map(k=>[k,cleanMetric(raw[k])]))}
}
const origins=['public-feed','public-api','shared-link','approved-export','imported']
function timestamp(value){
  return typeof value==='string'&&validDay(value.slice(0,10))&&Number.isFinite(Date.parse(value))&&
    /^\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d))?$/.test(value)?value:null
}
function signalWithContext(raw){
  const r=normalizeSignal(raw)
  const source=raw.source===undefined?'shared-link':raw.source
  const original=source==='imported'?raw.claimedSource:source
  if(!origins.includes(original)||original==='imported'||
    (original==='public-feed'&&(r.platform!=='youtube'||r.kind==='comment'))||
    (original==='public-api'&&!['mastodon','bluesky'].includes(r.platform)))throw Error('Check this record’s source and platform.')
  if(raw.collectedAt!=null&&!timestamp(raw.collectedAt))throw Error('Check when this record was collected.')
  return {...r,source,
    ...(source==='imported'?{claimedSource:original}:{}),
    ...(typeof raw.id==='string'&&/^ps-[a-f0-9]{24}$/.test(raw.id)?{id:raw.id}:{}),
    ...(r.kind==='creator'&&raw.account?{account:plain(raw.account,253)}:{}),
    ...(raw.description?{description:plain(raw.description,500)}:{}),
    ...(raw.place?{place:plain(raw.place,160)}:{}),
    ...(raw.collectedAt!==undefined?{collectedAt:timestamp(raw.collectedAt)}:{}),
    fullDate:timestamp(raw.publishedAt)}
}
function rank(r){
  return (r.summary?8:0)+(r.stance!=='unreviewed'?12:0)+(r.account?1:0)+(r.description?1:0)+
    (r.publishedAt?1:0)+metricKeys.filter(k=>r[k]!==null).length
}
function collection(input){
  const meta={schema:'public-signals/1',collectedAt:timestamp(input.collectedAt)}
  if(Array.isArray(input.accounts)&&input.accounts.length<=5&&input.accounts.every(s=>typeof s==='string'&&s.length<=270)){
    try{meta.accounts=parseAccounts(input.accounts.join('\n'))}catch{meta.accounts=[]}
  }
  if(typeof input.coverage==='string')meta.coverage=[...input.coverage].slice(0,500).join('')
  const {posts,replies}=input.limits||{}
  if(Number.isInteger(posts)&&posts>=1&&posts<=10&&Number.isInteger(replies)&&replies>=0&&replies<=5)meta.limits={posts,replies}
  if(Number.isSafeInteger(input.duplicates)&&input.duplicates>=0&&input.duplicates<=Number.MAX_SAFE_INTEGER-500)meta.duplicates=input.duplicates
  return meta
}
export function normalizeSample(input,live=false){
  const rows=Array.isArray(input)?input:input?.records
  if((input?.schema&&input.schema!=='public-signals/1')||!Array.isArray(rows)||rows.length>500)throw Error('Choose a public-signals/1 file or a list with at most 500 records.')
  const seen=new Map(),records=[],warnings=[],meta=collection(input)
  let duplicates=0,conflicts=0
  if(Array.isArray(input.warnings))for(const w of input.warnings.slice(0,21))if(typeof w==='string')warnings.push([...w].slice(0,500).join(''))
  for(const [index,row] of rows.entries()){
    try {
      const r=signalWithContext(row)
      if(seen.has(r.url)){
        duplicates++
        const i=seen.get(r.url),prior=records[i]
        if(r.kind!==prior.kind||r.parentUrl!==prior.parentUrl||r.summary&&prior.summary&&r.summary!==prior.summary||
          metricKeys.some(k=>r[k]!=null&&prior[k]!=null&&prior[k]!==r[k]))conflicts++
        if(rank(r)>rank(prior))records[i]=r
        continue
      }
      seen.set(r.url,records.length);records.push(r)
    } catch(e) {
      if(warnings.length<10)warnings.push('Item '+(index+1)+' skipped. '+e.message)
    }
  }
  const skipped=rows.length-duplicates-records.length
  if(skipped)warnings.push(`${skipped} ${skipped===1?'item could':'items could'} not be read.`)
  if(duplicates)warnings.push(`${duplicates} repeated ${duplicates===1?'link':'links'} hidden. Kept the more complete entry for each link.`)
  if(conflicts)warnings.push('Some repeated links disagree. Check the original files before drawing conclusions. Counts were kept together from one entry.')
  const prior=meta.duplicates||0
  if(duplicates)meta.duplicates=Math.min(Number.MAX_SAFE_INTEGER-500,prior+duplicates)
  return {records,warnings,meta,live,observed:meta.collectedAt?.slice(0,10)||''}
}
export function sampleFile(sample){
  return {...sample.meta,warnings:sample.warnings,records:sample.records.map(({fullDate,...r})=>({...r,publishedAt:fullDate||r.publishedAt||null}))}
}
export function researchText(doc){
  const value=JSON.stringify(doc)
  if(new TextEncoder().encode(value).length>4*1024*1024)throw Error('This file would exceed the 4 MB import limit. Save a smaller sample or export selected notes.')
  return value
}
export function reviewedFile(city,reports){
  const records=reports.filter(r=>r.mine&&r.city===city.id).map(r=>{
    const item=normalizeSignal(r)
    const stop=city.stops.find(s=>s.id===r.stops[0])
    return {...item,publishedAt:item.publishedAt||null,place:plain([stop?.name,city.name].filter(Boolean).join(', '),160),
      source:'shared-link',collectedAt:r.observed||null}
  })
  return {schema:'public-signals/1',collectedAt:new Date().toISOString(),coverage:'Manually selected observations. Dates on individual entries refer to when the source was seen. Visits are self-reported.',records,warnings:[],duplicates:0,accounts:[]}
}
export function matches(records,text,kind='all'){
  const words=text.trim().toLocaleLowerCase().split(/\s+/u)
  const context=new Map(records.map(r=>[r.url,[r.summary,r.account,r.description].join(' ')]))
  return records.filter(r=>{
    if(kind!=='all'&&kind!==r.kind)return false
    const haystack=[r.summary,r.description,r.account,networks[r.platform],r.url,r.parentUrl,context.get(r.parentUrl)].join(' ').toLocaleLowerCase()
    return words.every(term=>haystack.includes(term))
  })
}
export function makeReport(raw,city,stop,id,observed) {
  const signal=normalizeSignal(raw)
  const {platform,summary,publishedAt}=signal
  if(!summary)throw Error('Add the detail that helps another traveller decide.')
  if(!city.stops.some(s=>s.id===stop))throw Error('Choose a stop first.')
  if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,78}$/.test(id)||!validDay(observed))throw Error('This saved note needs a valid date and identifier.')
  if(publishedAt>observed)throw Error('The publication date is later than the date you saw it.')
  return {...signal,city:city.id,stops:[stop],id,mine:true,observed,source:networks[platform]+' · your note',dateLabel:publishedAt||'Date unknown'}
}
export function addToReports(list,report){
  const duplicate=list.find(r=>r.id!==report.id&&report.url===r.url&&r.city===report.city)
  if(duplicate)throw Error('This source already has a note here. Edit it in Field notes to change its stop.')
  if(list.some(r=>r.id===report.id))return list.map(r=>r.id===report.id?report:r)
  if(list.length>=250)throw Error('You have 250 notes. Back up your guide and remove an old note first.')
  return [report,...list]
}
export async function readPublic(options,signal){
  return normalizeSample(await collectPublic(options,signal),true)
}
export async function importSample(file){
  if(file.size>4*1024*1024)throw Error('Choose a JSON or XML file up to 4 MB.')
  let text
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())}
  catch{throw Error('Choose a readable UTF-8 JSON or XML file.')}
  if(text.trimStart().startsWith('<'))return normalizeSample(youtubeFeed(text))
  let doc
  try{doc=JSON.parse(text)}
  catch{throw Error('Choose a public-signals JSON file, a JSON list of post links or a saved YouTube XML feed.')}
  return normalizeSample(doc)
}
