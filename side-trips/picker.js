import { $, external } from './common/ui.js'
import { background, project, streetData, osmURL } from './map.js'
import { boxes, inBounds } from './route.js'
import { paintLabels } from './labels.js'

export function pickerMarkup(){
  return `<div class="picker">
    <div class="row between"><strong>Drop a pin</strong>
      <button type="button" id="zoom-picker" class="link">Wider view</button></div>
    <canvas id="pick-map" tabindex="0" aria-label="Choose a place. Click, or use the arrow keys to move the red pin. Coordinates are editable below."></canvas>
    <div class="row between small muted"><span id="pick-hint">Tap the map or enter coordinates.</span>${external(osmURL,'© OpenStreetMap contributors')}</div>
    <div class="split coordinates">
      <label>Latitude<input id="latitude" type="text" inputmode="decimal" required maxlength="14" placeholder="North"></label>
      <label>Longitude<input id="longitude" type="text" inputmode="decimal" required maxlength="14" placeholder="East"></label>
    </div>
  </div>`
}
export function mountPicker(city,stops,initial){
  const canvas=$('#pick-map'),full=$('#zoom-picker')
  const inputs=[$('#latitude'),$('#longitude')]
  const [a,b,c,d]=boxes[city.id]
  const outer=[[a,b],[c,d]],points=stops.map(s=>s.point)
  let wide=!!initial,data,projection,w,h
  const read=()=>inputs.map(el=>/^\d+(?:\.\d+)?$/.test(el.value.trim())?Number(el.value):NaN)
  function draw(){
    if(!canvas.isConnected)return
    const dpr=Math.min(window.devicePixelRatio||1,3)
    w=canvas.clientWidth;h=canvas.clientHeight
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
    const ctx=canvas.getContext('2d')
    ctx.scale(dpr,dpr)
    projection=project(wide?outer:points,w,h)
    const dark=matchMedia('(prefers-color-scheme:dark)').matches
    background(ctx,w,h,data,projection,dark)
    const here=read(),centres=points.map(projection.xy)
    paintLabels(ctx,city,stops,centres,w,h,projection,dark)
    const spot=(x,y,r,color)=>{
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()
      ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke()
    }
    centres.forEach(([x,y])=>spot(x,y,5,'#164e43'))
    const [x,y]=projection.xy(here)
    const hint=$('#pick-hint')
    if(inBounds(city,here)){
      if(x<0||x>w||y<0||y>h)hint.textContent='Pin is outside this view. Try Wider view.'
      else{
        hint.textContent='Red marks your choice. Green marks planned stops.'
        spot(x,y,9,'#bc3319')
        spot(x,y,1.5,'#fff')
      }
    }else hint.textContent=inputs.every(el=>el.value)?'Choose a point inside the city map.':'Tap the map or enter coordinates.'
    if(wide){
      const [x1,y1]=projection.xy(outer[0]),[x2,y2]=projection.xy(outer[1])
      ctx.strokeStyle=dark?'#f6f2e9':'#354d42';ctx.setLineDash([4,4]);ctx.strokeRect(x1,y2,x2-x1,y1-y2)
    }
  }
  function update(point){
    inputs.forEach((el,i)=>el.value=point[i].toFixed(6));draw()
  }
  canvas.addEventListener('click',e=>{
    const rect=canvas.getBoundingClientRect()
    update(projection.coordinates([e.clientX-rect.left,e.clientY-rect.top]))
  })
  canvas.addEventListener('keydown',e=>{
    if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return
    e.preventDefault()
    const [x,y]=inBounds(city,read())?projection.xy(read()):[w/2,h/2],step=e.shiftKey?16:3
    const dx=e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0
    const dy=e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0
    update(projection.coordinates([x+dx,y+dy]))
  })
  full.addEventListener('click',()=>{wide=!wide;full.textContent=wide?'Day view':'Wider view';draw()})
  inputs.forEach(el=>el.addEventListener('input',draw))
  if(initial){full.textContent='Day view';update(initial)}
  const obs=new ResizeObserver(()=>{if(!canvas.isConnected)obs.disconnect();else draw()})
  obs.observe(canvas)
  draw()
  streetData(city).then(v=>{data=v;draw()}).catch(()=>{if(canvas.isConnected)$('#pick-hint').textContent='The street layer is unavailable. Enter coordinates below.'})
  return read
}
