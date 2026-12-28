// Positions from the local OpenStreetMap extracts. Names are shortened to fit.
export const nearby={
  sapporo:[
    ['Odori Stn',43.0602455,141.3521469,true],['Maruyama Koen Stn',43.0557606,141.3194466,true],
    ['Clock Tower',43.0625566,141.3536455],['Nijo Market',43.0583492,141.3587574],
    ['Susukino Stn',43.0553612,141.3533762,true],['City Museum',43.0585319,141.3374679],
    ['Maruyama Park',43.0499136,141.3107908]
  ],
  kobe:[
    ['Motomachi Stn',34.6895717,135.1871543,true],['Shin-Kobe Stn',34.7064884,135.1956157,true],
    ['Sannomiya Stn',34.6945647,135.195217,true],['Maritime Museum',34.6829503,135.1884501],
    ['Kitano Ijinkan',34.70097,135.1912783],['City Museum',34.6872817,135.1929257],
    ['Ikuta Shrine',34.6947669,135.1904861],['Minato Motomachi Stn',34.6856332,135.1835416,true]
  ],
  chiangmai:[['Three Kings Monument',18.7902299,98.9873524],['Tha Phae Gate',18.7877625,98.9932697]],
  cebu:[['Plaza Sugbo',10.2930831,123.9023522],['Cathedral',10.2954644,123.9039555],['Carbon Market',10.2920131,123.8999261]]
}
const shortNames={odori:'Odori Park',tv:'TV Tower',garaku:'GARAKU',arcade:'Tanukikoji',park:'Maruyama Park',shrine:'Hokkaido Shrine',haru:'Haru',zoo:'Zoo',rokkatei:'Rokkatei',minsei:'Minsei',meriken:'Meriken Park',tower:'Port Tower',mentaki:'Nunobiki Falls',garden:'Ropeway',nishimura:'Nishimura',ippei:'Grill Ippei',gate:'Gate Market',chedi:'Chedi Luang',singh:'Phra Singh',chicken:'SP Chicken',sunday:'Sunday Market',fort:'Fort San Pedro',cross:'Magellan’s Cross',basilica:'Basilica',fortuna:'La Fortuna',museum:'Museum'}
function overlap([x,y,w,h],[l,t,a,b]){
  return x<l+a+4&&x+w+4>l&&y<t+b+4&&y+h+4>t
}
export function layoutLabels(stops,positions,width,height,measure,landmarks=[]){
  const occupied=positions.map(([x,y])=>[x-17,y-17,34,34])
  occupied.push([width-58,4,56,32])
  const labels=[]
  function insert(name,x,y,kind){
    const stop=kind==='stop'
    let text=name
    const chars=[...name],max=Math.min(width*.51,155)
    for(let count=chars.length;count>1&&measure(text)>max;count--)text=chars.slice(0,count-1).join('')+'…'
    const w=measure(text)+12,h=22,space=stop?23:8
    for(const [l,t] of [
      [x-w/2,y+space],[x-w/2,y-space-h],[x+space,y-h/2],[x-w-space,y-h/2],
      [x-15,y+space],[x-w+15,y-space-h],[x-w+15,y+space],[x-15,y-space-h]
    ]){
      const rect=[Math.max(5,Math.min(width-w-5,l)),t,w,h]
      if(Math.abs(rect[0]-l)>w*.45||t<6||t+h>height-32||occupied.some(r=>overlap(r,rect)))continue
      occupied.push(rect)
      labels.push({text,rect,x,y,kind})
      return true
    }
  }
  positions.forEach(([x,y],i)=>{
    const s=stops[i]
    insert(Object.hasOwn(shortNames,s.id)?shortNames[s.id]:s.name,x,y,'stop')
  })
  for(const [name,[x,y],rail] of landmarks){
    if(x<13||x>width-13||y<15||y>height-40||occupied.some(r=>overlap([x-4,y-4,8,8],r)))continue
    if(insert(name,x,y,rail?'rail':'poi'))occupied.push([x-4,y-4,8,8])
  }
  return labels
}
export function paintLabels(ctx,city,stops,positions,w,h,proj,dark){
  const others=(nearby[city.id]||[]).map(([name,lat,lng,rail])=>[name,proj.xy([lat,lng]),rail])
  ctx.save()
  ctx.font='600 12px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'
  const labels=layoutLabels(stops,positions,w,h,text=>Math.ceil(ctx.measureText(text).width),others)
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  for(const {text,rect:[l,t,a,b],x,y,kind} of labels){
    const rail=kind==='rail', stop=kind==='stop'
    const ink=dark?(stop?'#fffef9':rail?'#b3d9ff':'#e0e6de'):(stop?'#0e382e':rail?'#325673':'#464f47')
    if(!stop){
      ctx.fillStyle=ink
      ctx.beginPath()
      if(rail)ctx.rect(x-4,y-4,8,8)
      else ctx.arc(x,y,3,0,Math.PI*2)
      ctx.fill()
    }
    ctx.fillStyle=dark?'#1d2a24e6':stop?'#fffefbf2':'#fffefbce'
    ctx.beginPath()
    if(ctx.roundRect)ctx.roundRect(l,t,a,b,5)
    else ctx.rect(l,t,a,b)
    ctx.fill()
    ctx.fillStyle=ink
    ctx.fillText(text,l+a/2,t+b/2+.5)
  }
  ctx.restore()
}
