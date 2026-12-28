// Draw just the nearby streets, green spaces and water. No remote tile calls.
// OpenStreetMap contributors, ODbL 1.0. See maps/README.md.
import { $, esc, icon } from './common/ui.js'
import { paintLabels } from './labels.js'
const cache = new Map()
export const osmURL='https://www.openstreetmap.org/copyright'
export function mapMarkup(){
  return `<div id="map" aria-label="Stop locations" role="group">
    <canvas aria-hidden="true"></canvas><div class="pins"></div>
    <span class="north" aria-hidden="true">▲ N</span>
    <span id="scale"></span>
    <a class="attribution" href="${osmURL}" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>
  </div>`
}

export function project(points,width,height) {
  const lat = points.map(p=>p[0]), lon = points.map(p=>p[1])
  const centreY = (Math.min(...lat)+Math.max(...lat))/2, centreX=(Math.min(...lon)+Math.max(...lon))/2
  const yFactor=111195, xFactor=yFactor*Math.cos(centreY*Math.PI/180)
  const spanX=Math.max(500,(Math.max(...lon)-Math.min(...lon))*xFactor)
  const spanY=Math.max(400,(Math.max(...lat)-Math.min(...lat))*yFactor)
  const factor = Math.min(Math.max(width-104,80)/spanX,Math.max(height-128,80)/spanY)
  const xy = ([y,x])=>[(x-centreX)*xFactor*factor+width*.5,(centreY-y)*yFactor*factor+height*.49]
  const coordinates=([x,y])=>[centreY-(y-height*.49)/factor/yFactor,centreX+(x-width*.5)/factor/xFactor]
  return {xy,factor,coordinates}
}
export function background(ctx,w,h,data,proj,dark) {
  const paths=data?.paths||{}
  const {xy,factor}=proj
  const ink=dark ? {
    base:'#313a36',park:'#344e3b',water:'#244957',river:'#38606e',avenue:'#77847d',street:'#55635b',rail:'#9a9684',trail:'#798c78'
  } : {
    base:'#e8e7de',park:'#bfd6b9',water:'#a8ced8',river:'#9fc8d5',avenue:'#fffefa',street:'#faf9f6',rail:'#aaaba3',trail:'#dad9cb'
  }
  ctx.fillStyle=ink.base; ctx.fillRect(0,0,w,h)
  if (!data) return
  const [,left,top]=data.box
  const [x0,y0]=xy([top,left]), [x1,y1]=xy([top-.00001,left+.00001])
  const dx=x1-x0,dy=y1-y0
  function path(points) {
    ctx.moveTo(x0+points[0]*dx,y0+points[1]*dy)
    for(let i=2;i<points.length;i+=2) ctx.lineTo(x0+points[i]*dx,y0+points[i+1]*dy)
  }
  ctx.lineJoin='round';ctx.lineCap='round'
  for(const key of ['park','water','coast','river','trail','street','avenue','rail']) {
    const fill=key==='park'||key==='water'||key==='coast'
    const color=key==='coast'?ink.water:ink[key]
    ctx.fillStyle=color;ctx.strokeStyle=color
    ctx.lineWidth={trail:.85,street:Math.min(5,Math.max(1.4,6*factor)),avenue:Math.min(9,Math.max(3,13*factor)),rail:1.6,river:2.1}[key]||1
    ctx.setLineDash(key==='rail'?[5,4]:[])
    if (!fill) ctx.beginPath()
    for(const line of paths[key]||[]) {
      if(fill) ctx.beginPath()
      path(line)
      if(key==='coast'){
        if(line[0]===line.at(-2)&&line[1]===line.at(-1)) continue
        if(line.length<32) continue
        ctx.lineTo(x0+line.at(-2)*dx,h+5000)
        ctx.lineTo(x0+line[0]*dx,h+5000)
      }
      if(fill) {ctx.closePath();ctx.fill()}
    }
    if(!fill) ctx.stroke()
  }
  ctx.setLineDash([])
}
export function spread(points,w,h) {
  const out=[]
  for(const [x,y] of points){
    let best=[x,y],score=Infinity
    for (let r=0;r<=120;r+=8){
      for(let a=0;a<2*Math.PI;a+=Math.PI/8) {
        let px=x+r*Math.cos(a),py=y+r*Math.sin(a)
        if(px<26||px>w-26||py<26||py>h-46)continue
        const cost=r+out.reduce((n,[u,v])=>n+Math.max(0,49-Math.hypot(px-u,py-v))*16,0)
        if(cost<score) {score=cost; best=[px,py]}
      }
      if(score<=r)break
    }
    out.push(best)
  }
  return out
}

let observer
const pending=new Map()
export function streetData(city){
  if(cache.has(city.id))return Promise.resolve(cache.get(city.id))
  if(pending.has(city.id))return pending.get(city.id)
  const request=fetch('maps/'+city.id+'.json').then(res=>{if(!res.ok)throw new Error();return res.json()}).then(data=>{
    cache.set(city.id,data);return data
  }).finally(()=>pending.delete(city.id))
  pending.set(city.id,request)
  return request
}
export function mountMap(city,stops,selected='',finished=[]) {
  observer?.disconnect()
  const host=$('#map')
  if(!host||!stops.length)return
  const canvas=$('canvas',host),pins=$('.pins',host)
  pins.innerHTML=stops.map((p,i)=>`<button class="pin ${p.id===selected?'active':''} ${finished.includes(p.id)?'complete':''}" data-do="stop" data-id="${esc(p.id)}" title="${esc(p.name)}" aria-label="Stop ${i+1}, ${esc(p.name)}"><span>${i+1}</span></button>`).join('')
  const paint=()=>{
    if (!host.isConnected)return
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h)return
    const dpr=Math.min(3,window.devicePixelRatio||1)
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
    const ctx=canvas.getContext('2d')
    ctx.scale(dpr,dpr)
    const coords=stops.map(stop=>stop.point)
    const proj=project(coords,w,h),px=coords.map(proj.xy)
    const dark=matchMedia('(prefers-color-scheme:dark)').matches
    background(ctx,w,h,cache.get(city.id),proj,dark)
    ctx.beginPath();px.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
    ctx.strokeStyle=dark?'#202824':'#fffefb';ctx.lineWidth=6;ctx.stroke()
    ctx.strokeStyle=dark?'#95d9c5':'#205344';ctx.lineWidth=2.4;ctx.setLineDash([5,5]);ctx.stroke();ctx.setLineDash([])
    const positions=spread(px,w,h)
    positions.forEach(([x,y],i)=>{
      let [a,b]=px[i]
      if(Math.hypot(a-x,b-y)>4){
        ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(x,y);ctx.lineWidth=1.5;ctx.stroke()
        ctx.beginPath();ctx.arc(a,b,3,0,2*Math.PI);ctx.fillStyle=ctx.strokeStyle;ctx.fill()
      }
      const pin=pins.children[i]
      pin.style.left=x+'px';pin.style.top=y+'px'
    })
    paintLabels(ctx,city,stops,positions,w,h,proj,dark)
    const m=[25,50,100,200,500,1000,2000,5000].filter(v=>v*proj.factor<=76).at(-1)||25
    const scale=$('#scale',host)
    scale.style.width=(m*proj.factor)+'px';scale.textContent=m>=1000?(m/1000)+' km':m+' m'
  }
  observer=new ResizeObserver(paint);observer.observe(host);paint()
  const theme=matchMedia('(prefers-color-scheme:dark)')
  if(mountMap.repaint)theme.removeEventListener('change',mountMap.repaint)
  mountMap.repaint=paint
  theme.addEventListener('change',paint)
  if(!cache.has(city.id)){
    streetData(city).then(paint).catch(()=>{if(host.isConnected)$('.north',host).textContent='Pins only · ▲ N'})
  }
}

// The handout must work with no JavaScript and no map service. Repaint the
// street layer and the DOM pins together at a consistent print resolution.
export async function pocketMap(city,stops){
  const data=await streetData(city)
  if(!data?.paths||!stops.length)throw Error('The street map is unavailable. Try reopening Side Trips.')
  const w=520,h=389
  const canvas=document.createElement('canvas')
  canvas.width=w*2;canvas.height=h*2
  const ctx=canvas.getContext('2d')
  if(!ctx)throw Error('The browser could not draw a map.')
  ctx.scale(2,2)
  const coords=stops.map(s=>s.point),proj=project(coords,w,h),px=coords.map(proj.xy)
  const positions=spread(px,w,h)
  background(ctx,w,h,data,proj,false)
  const green='#164e43'
  ctx.beginPath()
  px.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
  ctx.strokeStyle='#fffdf9';ctx.lineWidth=6;ctx.stroke()
  ctx.strokeStyle=green;ctx.lineWidth=2.4;ctx.setLineDash([5,5]);ctx.stroke();ctx.setLineDash([])
  for(let i=0;i<positions.length;i++){
    const [x,y]=positions[i],[a,b]=px[i]
    if(Math.hypot(a-x,b-y)>4){
      ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(x,y);ctx.lineWidth=1.5;ctx.stroke()
      ctx.beginPath();ctx.arc(a,b,3,0,2*Math.PI);ctx.fillStyle=green;ctx.fill()
    }
  }
  paintLabels(ctx,city,stops,positions,w,h,proj,false)
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font='700 17px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'
  for(let i=0;i<positions.length;i++){
    const [x,y]=positions[i]
    ctx.beginPath();ctx.arc(x,y,17,0,2*Math.PI)
    ctx.fillStyle=green;ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='white';ctx.stroke()
    ctx.fillStyle='white';ctx.fillText(String(i+1),x,y+1)
  }
  const m=[25,50,100,200,500,1000,2000].filter(v=>v*proj.factor<=88).at(-1)||25
  const d=m*proj.factor
  ctx.font='600 12px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'
  ctx.fillStyle='#fffdf9'
  ctx.fillRect(6,h-27,Math.max(48,d+10),24);ctx.fillRect(w-49,7,41,25)
  ctx.fillStyle='#1d241f'
  ctx.fillRect(11,h-7,d,2)
  ctx.fillText(m>=1000?m/1000+' km':m+' m',6+Math.max(48,d+10)/2,h-16)
  ctx.fillText('▲ N',w-29,20)
  const result=canvas.toDataURL('image/png')
  if(!result.startsWith('data:image/png;base64,'))throw Error('The map could not be saved.')
  return result
}
