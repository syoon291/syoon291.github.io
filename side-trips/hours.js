// Public opening hours checked on 28 December 2026. An exception in a
// published calendar takes precedence over a recurring weekday pattern.
import { validDay } from './signals.js'
import { clock, toMinutes } from './model.js'
const minsei={
  '2026-12':[7,8,14,21,22],
  '2027-01':[1,5,6,12,18,25,26,27],
  '2027-02':[1,8,15,16,24]
}
const nishimura=['2026-12-31','2027-01-25','2027-02-24','2027-03-31','2027-04-26','2027-05-31',
  '2027-06-28','2027-07-26','2027-08-30','2027-09-27','2027-10-25','2027-11-29','2027-12-31']
const sources={
  tv:'https://www.tv-tower.co.jp/ch/news.html?n=235',
  zoo:'https://www.city.sapporo.jp/zoo/s077/166519.html',
  nishimura:'https://kobe-nishimura.jp/',minsei:'https://www.minsei.net/',
  tower:'https://www.kobe-port-tower.com/faq/',
  fort:'https://www.tourism.gov.ph/explore/fort-san-pedro/',
  cross:'https://www.tourism.gov.ph/explore/magellan-s-cross/',
  chedi:'https://www.tourismthailand.org/Attraction/wat-chedi-luang-varavihara',
  singh:'https://thai.tourismthailand.org/Attraction/วัดพระสิงห์วรมหาวิหาร',
  sunday:'https://www.tourismthailand.org/Articles/yummy-delicacies-at-chiang-mai-night-market'
}
const windows={
  // Arrival, last order or entry if distinct, closing time, kind of cut-off.
  tv:[540,1310,1320,'entry'],garaku:[690,900,930,'order'],haru:[660,825,840,'order'],
  rokkatei:[630,1020,1050,'order'],minsei:[690,840,870,'order'],tower:[540,1350,1380,'entry'],
  nishimura:[510,null,1320],ippei:[1020,1200,1230,'order'],gate:[180,null,660],chedi:[480,null,1020],
  singh:[360,null,1080],sunday:[1020,null,1320],fort:[480,null,1020],cross:[480,null,1080],
  basilica:[240,null,1260]
}
export function plusDays(date,n=0){
  if(!validDay(date)||!Number.isInteger(n))return ''
  return new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
}
export function displayDate(iso,short=false){
  return iso?new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric',...(!short&&{year:'numeric'})}).format(new Date(iso)):''
}
export function localToday(city,now=new Date()){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:city.zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now)
  const by=Object.fromEntries(parts.map(p=>[p.type,p.value]))
  return [by.year,by.month,by.day].join('-')
}
export function zooClosed(date){
  const d=new Date(date),month=d.getUTCMonth()+1,day=d.getUTCDate()
  if(month===12&&day>=29)return true
  const second=8+(3-new Date(date.slice(0,8)+'01').getUTCDay()+7)%7
  if([4,11].includes(month)&&day>=second-2&&day<=second+2)return true
  return (month===8?second-7:second)===day||second+14===day
}
export function checkStop(stop,date=''){
  const {id}=stop,start=toMinutes(stop.time),finish=start+stop.mins
  const warning=(message,type='check',link)=>({id,name:stop.name,message,type,link:link||sources[id]||stop.source?.[1]||''})
  const closure=(msg,url)=>warning(msg,'closed',url)
  const dated=validDay(date)
  const day=dated?new Date(date).getUTCDay():null
  const month=dated?Number(date.slice(5,7)):null
  if(dated){
    if(stop.unavailable?.some(([from,to])=>date>=from&&date<=to))return closure('The ropeway and gardens close for inspection from Jan 22 through Feb 19, 2027. Keep the falls and head back into town.')
    if(id==='tv'&&date==='2027-01-01')return closure('The tower closes for New Year’s Day. Look east from the park instead.')
    if(id==='zoo'&&zooClosed(date)){
      if(date.startsWith('2027')||month===12&&Number(date.slice(-2))>=29)return closure('The zoo is closed. Check the café before walking uphill.')
      return warning('A regular zoo closure falls on this date. Check the calendar for holiday shifts.')
    }
    if(id==='rokkatei'&&date==='2026-12-31')return closure('The café is closed, even though the shop is open.','https://www.rokkatei.co.jp/wp-content/uploads/2026/12/2594ee6972b7d5ae481e904eb190953d.pdf#page=2')
    if(id==='minsei'){
      const calendar=minsei[date.slice(0,7)]
      if(calendar?.includes(Number(date.slice(-2))))return closure('The restaurant lists this as a day off. Choose a different lunch in Nankinmachi.')
      if(!calendar&&day===1)return warning('Usually closed on Mondays. If Monday is a holiday, the closure can shift to Tuesday.')
      if(!calendar&&day===2)return warning('Check for a Tuesday closure if Monday was a public holiday.')
    }
    if(id==='nishimura'){
      if(nishimura.includes(date))return closure('The main café lists this as a day off. Check another branch.')
      if((date<'2026-12-01'||date>'2027-12-31')&&day===1&&plusDays(date,7).slice(0,7)!==date.slice(0,7))return warning('The main café usually closes on the last Monday. Check the monthly notice.')
    }
    if(id==='ippei'&&date>='2026-12-30'&&date<='2027-01-05')return closure('No dinner service during the New Year break. The restaurant reopens Jan 6.','https://grill-ippei.co.jp/【年末年始の営業のお知らせ🎍】/')
    if(id==='sunday'&&day!==0)return closure('Walking Street runs on Sunday evenings. Leave the evening free or move your visit.')
    const exception=(id==='rokkatei'&&date==='2027-02-23')||(id==='ippei'&&date==='2027-01-06')
    if(id!=='minsei'&&!exception&&stop.closed?.includes(day))return closure('Normally closed on '+['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][day]+'s. Check for exceptions before going.')
    if(id==='garaku'&&date>='2027-01-01'&&date<='2027-01-06')return warning('New Year service is unconfirmed. Check the latest notice before lining up.')
    if(id==='shrine'&&date.slice(5)>='01-01'&&date.slice(5)<='01-03')return warning('Allow more time for New Year visitors and access restrictions.')
    if(id==='basilica'&&((date>='2027-01-07'&&date<='2027-01-17')||date==='2027-01-22'))return warning('Fiesta Señor brings special services and crowds. Check the programme before visiting.','check','https://santoninodecebubasilica.org/events/fiesta-senor-2027-2/')
  }
  if(id==='museum'&&!((start>=480&&finish<=705)||(start>=780&&finish<=1005)))return warning('Allow for the midday break. Visit within 08:00–11:45 or 13:00–16:45.')
  if(id==='garden'&&start<570)return warning('The first ropeway ascent is at 09:30. Garden entry starts at 10:00.')
  if(id==='garden'&&finish>1005)return warning('Check the last ride down. Operating times vary by season and weather.')
  if(id==='chicken'&&(start<660||start>=960))return warning('Listings disagree on closing time. Aim for lunch and check whether the chicken has sold out.')
  const winter=!month||month<3||month>10
  const window=id==='zoo'?[570,winter?930:960,winter?960:990,'entry']:windows[id]
  if(window){
    const [open,last,close,kind]=window
    if(start<open-(id==='garaku'?10:0)||finish<=open)return warning(`Plan for ${clock(open)} or later.${id==='garaku'?' Allow a few minutes for the queue.':''}`)
    if(last!=null&&start>=last)return warning(`Reach the counter before ${clock(last)} for the last ${kind}.`)
    if(finish>close)return warning(`This visit runs past ${clock(close)}, the ${id==='sunday'?'approximate ':id==='zoo'&&!dated?'winter ':''}closing time. Shorten it or start earlier.`)
  }
  if(id==='basilica'&&(day===5||day===0)&&start<(day===5?720:660)&&finish>600)return warning('A service is scheduled at 10:00'+(day===5?' and 11:00':'')+'. Keep sightseeing outside during Mass.')
  return null
}
export function warningsFor({stops,plan,index,city}){
  const date=plusDays(plan.date,index)
  const list=stops.map(s=>checkStop(s,date)).filter(Boolean)
  for(const issue of list){
    if(issue.id==='zoo'&&issue.type==='closed'){
      const cafe=city.stops.find(s=>s.id==='rokkatei')
      if(cafe&&checkStop(cafe,date)?.type==='closed')issue.message='Both the zoo and Rokkatei café are closed. Finish after lunch or choose another pin.'
    }
  }
  return list
}
