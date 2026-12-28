// Dated paraphrases of public reports. A source can apply to several stops.
// Each entry has one canonical source, even where it appears at several pins.
export const questions={
  sapporo:[
    ['How long should I leave for curry?', 'Plan for a wait. Check for a ticket before you walk away. A dinner queue from an old diary cannot predict your lunch.'],
    ['Which café is at the shrine?', 'The shrine tea shop and Rokkatei’s Maruyama café are different stops. Check the Japanese branch name before setting out.']
  ],
  kobe:[
    ['Eat first or head for the harbour?', 'Minsei lists a 14:00 last order for lunch. Start in Chinatown and leave the flexible waterfront walk for afterwards.'],
    ['Should I hike down from the garden?', 'Some walkers loved the descent. Others remember the stairs. This route visits the lower falls separately so you can ride both ways.']
  ],
  chiangmai:[['What if the chicken shop is busy?', 'One diner took a whole chicken away. Check what is available before waiting for a table. Keep this as a lunch stop.']],
  cebu:[['What might hold up this short walk?', 'One traveller had trouble paying with a large bill and met a security check at the basilica. Bring smaller bills and leave lunch flexible.']]
}
const yt=(id)=>'https://www.youtube.com/watch?v='+id
const diary=(id)=>'https://4travel.jp/travelogue/'+id
const reddit=(forum,id)=>'https://www.reddit.com/r/'+forum+'/comments/'+id
const link=(id,city,stops,kind,source,url,summary,meta={})=>({
  id,city,stops,kind,source,url,summary,observed:'2026-12-28',stance:'neutral',...meta
})
export const evidence=[
  link('zoo-photographer','sapporo',['shrine','zoo'],'visitor','note · winter diary','https://note.com/fair_viola1285/n/n398fba6efa0d',
    'A photographer went from the shrine to the zoo and spent two hours there, despite the cold. Allow for stops to take pictures.',{dateLabel:'7 Jan 2026',stance:'positive'}),
  link('shrine-mochi','sapporo',['shrine'],'creator','Lemon8 · shrine visit','https://www.lemon8-app.com/@user3276721549997/7590160626803098123?region=jp',
    'The creator recommends warm Hangan-sama mochi at Rokkatei’s shrine shop. It is a different stop from the Maruyama café.',{dateLabel:'Edited 31 Dec 2025',saves:8,stance:'positive'}),
  link('tower-stairs','kobe',['tower'],'creator','Lemon8 · tower visit','https://www.lemon8-app.com/@takko_shonan/7374045228426068486?region=jp',
    'This visitor took the lift partway and climbed stairs to the roof. Ask about access if stairs could be a problem.',{dateLabel:'Edited 29 May 2024',saves:8,replies:17,stance:'mixed'}),
  link('soup-dinner','sapporo',['garaku'],'visitor','4travel · dinner diary',diary('11893656'),
    'At the main shop this visitor took a dinner ticket at 16:30 and sat down around 17:20. The first 30 minutes were before opening.',{dateLabel:'Trip · 26 Feb 2024',likes:1,likesFor:'diary',stance:'caution'}),
  link('soup-review','sapporo',['garaku'],'creator','FoodTravelSG8 · YouTube description',yt('e5L_tbQpNTY'),
    'The description warns about waits at peak lunch and dinner times. It gives no wait length.',{dateLabel:'18 Dec 2018',likes:9,views:2180,stance:'caution'}),
  link('soup-comment','sapporo',['garaku'],'comment','Reddit · r/Sapporo',reddit('Sapporo','1ioy0cj'),
    'One commenter suggested Sitatte as a quieter branch. Today’s wait and the branch’s status still need checking.',{dateLabel:'Thread · exact date unknown',stance:'mixed'}),
  link('soup-lead','sapporo',['garaku'],'lead','TikTok Notes · search excerpt','https://notes.tiktok.com/%40letsgojalanjalan/7442312126490591752?region=my',
    'The excerpt mentions a queue ticket at GARAKU. The original post could not be opened. Check at the door.',{stance:'unreviewed'}),
  link('sapporo-pair','sapporo',['odori','arcade'],'comment','Reddit · r/Sapporo',reddit('Sapporo','1ezrq8h'),
    'A commenter recommended walking Odori Park and browsing Tanukikoji on the same visit.',{dateLabel:'Thread · exact date unknown',stance:'positive'}),
  link('two-shops','sapporo',['shrine','rokkatei'],'visitor','4travel · Maruyama diary',diary('11396244'),
    'The writer visited both Rokkatei locations and ate the hot Hangan-sama cake at the shrine tea shop. Check which branch you want.',{dateLabel:'Trip · Aug 2018',likes:89,likesFor:'diary'}),
  link('kobe-lunch','kobe',['minsei'],'venue','Minsei · restaurant', 'https://www.minsei.net/company',
    'The restaurant lists a 14:00 last lunch order. Check its weekly closures before setting a date.'),
  link('mountain-walk','kobe',['garden','mentaki'],'visitor','4travel · Kobe diary',diary('12089087'),
    'A traveller rode uphill and chose to come down on foot to see the falls. Decide on the descent before buying tickets.',{dateLabel:'Trip · 27 Nov 2026',likes:21,likesFor:'diary',stance:'positive'}),
  link('last-ride','kobe',['garden'],'comment','4travel · public exchange',diary('11903290'),
    'A commenter gave up on a night view because they expected to miss closing time. Check the last ride before going late.',{dateLabel:'Comment · 26 Nov 2024',stance:'caution',contextLikes:106}),
  link('wet-climb','kobe',['mentaki','garden'],'creator','Christy Park · YouTube description',yt('iAAYkV_hdEg'),
    'The creator describes a hard climb from Shin-Kobe and changing plans in the rain. The separate lower-falls walk keeps the descent optional.',{dateLabel:'20 Jun 2024',likes:34,views:2490,stance:'caution'}),
  link('garden-after-rain','kobe',['garden'],'creator','CuriousRadish · YouTube description',yt('XNrDHEdi_xc'),
    'Lunch, mist after the rain and the mid-station terrace stood out on this trip. Leave time to stop on the way down.',{dateLabel:'16 Oct 2025',likes:6,views:592,stance:'positive'}),
  link('kobe-steps','kobe',['garden','mentaki'],'comment','Reddit · r/JapanTravelTips',reddit('JapanTravelTips','1s85ali'),
    'A visitor praised the gardens and described many steps even on the shorter walk down.',{stance:'mixed',firsthand:true}),
  link('kobe-descent','kobe',['garden','mentaki'],'comment','Reddit · r/OsakaTravel',reddit('OsakaTravel','1vslfgw'),
    'One visitor recommended riding up and hiking back. This guide leaves that choice to you.',{stance:'positive'}),
  link('kobe-notes','kobe',['garden'],'lead','TikTok Notes · search excerpt','https://notes.tiktok.com/%40fiarproof/7223734560901628417?region=sg',
    'The excerpt pairs Kitano’s Western houses with the gardens in winter. The original was unavailable. Check winter operating dates first.',{stance:'unreviewed'}),
  link('gate-stalls','chiangmai',['gate'],'visitor','Google reviews on Wanderlog','https://wanderlog.com/place/details/449095/mercato-di-porta-chiang-mai',
    'A reviewer saw many local residents picking up breakfast here. Choose the morning for a look at everyday market shopping.',{dateLabel:'Review · 16 Jul 2026',stance:'positive'}),
  link('chedi-carving','chiangmai',['chedi','singh'],'creator','Tantrumming Trailblazers · family diary','https://tantrummingtrailblazers.com/thailand/a-family-day-among-ancient-giants-exploring-wat-phra-singh-wat-chedi-luang/',
    'A family circled the base at Wat Chedi Luang to find the carved elephants. Leave time to see more than the front.',{dateLabel:'2 Jul 2025',stance:'positive'}),
  link('takeout','chiangmai',['chicken'],'visitor','Google review on Wanderlog','https://wanderlog.com/place/details/374664/sp-chicken',
    'One diner took a whole chicken away. Ask if takeaway is available before joining a line.',{dateLabel:'Review · 8 Jan 2026'}),
  link('chicken-sauces','chiangmai',['chicken'],'creator','Eating Thai Food · restaurant visit','https://www.eatingthaifood.com/restaurants/sp-chicken-chiang-mai/',
    'Two diners shared a whole bird with three sauces. The writer found the drumsticks small.',{stance:'mixed'}),
  link('cebu-bills','cebu',['fort','cross','basilica'],'visitor','APAC travel diary · note','https://note.com/yobhtamap/n/nae65028b162b',
    'A traveller skipped the fort after trouble paying with a ₱1,000 bill. Their diary places the cross and basilica five minutes apart, with security and a Sunday crowd at the church.',{dateLabel:'18 Aug 2026',stance:'caution'}),
  link('cebu-upstairs','cebu',['fort','cross','basilica'],'creator','A Traveller from Romblon · diary','https://atravellerfromromblon.wordpress.com/2013/02/21/cebu-my-first-solo-backpacking/',
    'An earlier visitor explored the upper level at the fort and paired the cross with the basilica. Check which sections are open today.',{dateLabel:'21 Feb 2013',stance:'positive'}),
  link('legaspi-counter','cebu',['fortuna'],'visitor','Google review on Wanderlog','https://wanderlog.com/place/details/2368091/la-fortuna-bakery--cafe-%E8%81%8A%E6%87%89%E9%BD%8A',
    'At the Legaspi Street branch a lunch visitor found a canteen counter with rice meals. The portion felt small. Ask what comes with the dish today.',{dateLabel:'Review · 5 Sep 2026',stance:'mixed'})
]
export const kinds={creator:'Creator',visitor:'Visitor report',comment:'Comment',lead:'Unverified lead',venue:'Venue'}
export const stances={positive:'Recommended',caution:'Watch out',mixed:'Mixed',neutral:'Observation',unreviewed:'For review'}
export function reportsFor(list,city,ids,kind='all'){
  return list.filter(r=>r.city===city.id&&(!ids||r.stops.some(id=>ids.includes(id)))&&(kind==='all'||r.kind===kind))
}
export function metrics(r){
  return ['likes','views','replies','shares','boosts','reposts','saves'].filter(key=>Number.isSafeInteger(r[key])&&r[key]>=0)
    .map(k=>r[k].toLocaleString('en-US')+' '+(k==='likes'&&r.likesFor?'diary ': '')+(r[k]===1?(k==='replies'?'reply':k.slice(0,-1)):k))
}
// A reply describes a personal visit only when the reviewer says so.
// A support question and a secondhand recommendation still belong in context.
export function experienceSummary(group){
  const people=group.filter(r=>r.kind==='visitor'||r.kind==='comment')
  const awaiting=people.filter(r=>r.stance==='unreviewed').length
  const visits=people.filter(r=>r.stance!=='unreviewed'&&(r.kind==='visitor'?r.firsthand!==false:r.firsthand===true))
  const issues=visits.filter(r=>r.stance==='mixed'||r.stance==='caution').length
  const remainder=people.length-visits.length-awaiting
  const lines=[visits.length?`${visits.length} ${visits.length===1?'report describes':'reports describe'} a personal visit.`:'No reviewed firsthand visits in this selection.']
  if(issues)lines.push(`${issues} ${issues===1?'mentions':'mention'} a drawback.`)
  if(remainder)lines.push(`${remainder} other ${remainder===1?'observation':'observations'}.`)
  if(awaiting)lines.push(`${awaiting} ${awaiting===1?'entry needs':'entries need'} review.`)
  return {text:lines.join(' '),visits:visits.length,issues,awaiting,remainder}
}
