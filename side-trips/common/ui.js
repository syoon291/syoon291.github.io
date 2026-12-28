const symbols = {
  logo:'M3 18 8.5 5l7-2L21 16l-5.5 5-7-3L3 21Zm5.5-13v13m7-15v18M5.2 13.5c7.5-9 6.6 5.1 13.9-2.5',
  travel:'m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15m6-12v15',
  pin:'M19 10c0 5-7 12-7 12s-7-7-7-12a7 7 0 0 1 14 0ZM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  route:'M6 6.5h11a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h11m-3-3 3 3-3 3M7 6.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  list:'M9 5h12M9 12h12M9 19h12M3 5h.4M3 12h.4M3 19h.4',
  go:'M5 12h14m-6-6 6 6-6 6', arrow:'M5 19 19 5M6 5h13v13',back:'M19 12H5m6 6-6-6 6-6',
  close:'m5 5 14 14M5 19 19 5',down:'m6 9 6 6 6-6',up:'m6 15 6-6 6 6', next:'m9 6 6 6-6 6',
  add:'M12 4v16M4 12h16', minus:'M4 12h16', check:'m4 12 5 5L20 6',
  mark:'M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4Z',
  notes:'M4 4h16v13H9l-5 4ZM8 9h8m-8 4h5', clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
  edit:'M4 16 16.5 3.5a2.8 2.8 0 0 1 4 4L8 20l-5 1Zm10-10 4 4M14 20h7',
  tune:'M4 7h11M19 7h1M4 17h2M11 17h9M19 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM11 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  calendar:'M4 5h16v16H4Zm0 5h16M8 3v4m8-4v4M8 15h2m4 0h2',
  share:'M12 15V2m-5 5 5-5 5 5M5 10H3v11h18V10h-2',
  download:'M12 3v12m-5-5 5 5 5-5M3 17v4h18v-4',
  copy:'M9 9h12v12H9ZM15 6V3H3v12h3',
  food:'M4 3v5a3 3 0 0 0 6 0V3M7 3v18m12 0V3q-5 1-5 11h5',
  translate:'M3 5h12m-6 0V2m4 3Q11 14 3 17m2-9q1 4 6 7m1 6 5-12 5 12m-8-4h6',
  link:'M10 14l4-4M6.5 11 4 13.5a4.6 4.6 0 0 0 6.5 6.5l3-3m-3-10 3-3A4.6 4.6 0 0 1 20 10.5L17 13',
  print:'M7 8V3h10v5m-10 9H3V9h18v8h-4M7 14h10v7H7Z',
  grid:'M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h6v6h-6Z',
  play:'M6 4v16l14-8Z',film:'M3 7h18v14H3ZM3 7V4l17-2 1 5M7 4l3 3m4-4 3 4m-7 5v5l5-2.5Z',
  lock:'M5 10h14v11H5Zm3 0V7a4 4 0 1 1 8 0v3m-4 4v3',
  info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 11v5m0-9v.3',
  image:'M3 4h18v16H3Zm0 13 6-6 5 5 3-3 4 4M17 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
  undo:'M3 10h11a6 6 0 0 1 0 12h-4m-1-7-6-5 6-5',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  sound:'M11 4 6 9H3v6h3l5 5V4m4 5c2 1 2 5 0 6m3-9c4 3 4 9 0 12',
  warn:'M12 3 2 21h20Zm0 7v4m0 3v.3',
}
export function icon(id, size=19) {
  return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${symbols[id] ?? symbols.info}"/></svg>`
}
export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
}
export function safeURL(raw) {
  try {
    const u = new URL(String(raw))
    if (u.protocol !== 'https:' || u.username || u.password || u.port || !u.hostname.includes('.')) return ''
    return u.href
  } catch { return '' }
}
export function external(url,label,cls='inline') {
  const target = safeURL(url)
  return target ? `<a href="${esc(target)}" target="_blank" rel="noopener noreferrer" class="${cls}">${esc(label)} ${icon('arrow',15)}</a>` : esc(label)
}
export const $ = (selector,root=document) => root.querySelector(selector)
export const $$ = (selector,root=document) => [...root.querySelectorAll(selector)]
export function fileDownload(name,data,type='application/json') {
  const a = document.createElement('a')
  a.download = name
  a.href = URL.createObjectURL(new Blob([data],{type}))
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href),30000)
}
export function action(label,key,id='',symbol='',extra='') {
  return `<button type="button" class="btn ${extra}" data-do="${key}" data-id="${esc(id)}">${symbol?icon(symbol):''}${esc(label)}</button>`
}
export function small(label,key,id,symbol,extra='') {
  return `<button type="button" aria-label="${esc(label)}" title="${esc(label)}" class="square ${extra}" data-do="${key}" data-id="${esc(id)}">${icon(symbol,21)}</button>`
}
export function expandArea(el) {
  if (!el.matches('textarea')) return
  el.style.height = 'auto'
  el.style.height = Math.min(el.scrollHeight + 3, window.innerHeight*.55,440)+'px'
}
export function notice(message) {
  const el = $('#notice')
  const target = $('dialog[open]') || document.body
  if (el.parentElement!==target) target.append(el)
  clearTimeout(notice.timer)
  el.textContent = message
  el.hidden = false
  notice.timer = setTimeout(()=>{el.hidden=true},5000)
}
export async function copyText(content) {
  try {
    await navigator.clipboard.writeText(content)
    notice('Copied')
  } catch {
    const wrap=document.createElement('dialog')
    wrap.innerHTML=`<div class="body"><label>Copy this text<textarea rows="5" readonly>${esc(content)}</textarea></label><button class="btn primary">Done</button></div>`
    $('button',wrap).addEventListener('click',()=>wrap.close())
    wrap.addEventListener('close',()=>wrap.remove(),{once:true})
    document.body.append(wrap); wrap.showModal(); $('textarea',wrap).select()
  }
}
export function installUI(){
  document.addEventListener('close',e=>{
    const el=$('#notice')
    if(el&&e.target.contains(el)) document.body.append(el)
  },true)
  document.addEventListener('input', e=>expandArea(e.target))
  document.addEventListener('click',e=>{
    if (e.target.closest('[data-do="close"]')) e.target.closest('dialog')?.close()
  })
}
export function openSheet(title,markup,opts={}) {
  const el = $('#sheet')
  const live=$('#notice')
  if(live){live.hidden=true;document.body.append(live)}
  el.className=opts.className||''
  el.innerHTML = `<div class="sheet-head"><h2 id="sheet-title">${esc(title)}</h2>${small('Close','close','','close')}</div><div class="body"><p class="callout caution small" id="sheet-save-state" role="status" ${$('#save-state')?.hidden===false?'':'hidden'}>Edits are in this tab only. Save a private backup before closing.</p>${markup}</div>`
  if (!el.open) el.showModal()
  el.scrollTop=0
  $$('textarea',el).forEach(expandArea)
  if (opts.focus) $(opts.focus,el)?.focus()
  else $('.sheet-head button',el).focus({preventScroll:true})
  return el
}
