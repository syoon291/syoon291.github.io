// Suggested local arrivals and time on site. The fifth stop in each city
// is an optional return after lunch, outside the morning walk.
export const chiangmai = {
  id:'chiangmai',name:'Chiang Mai',local:'เชียงใหม่',region:'Chiang Mai Province',country:'Thailand',
  lang:'th',language:'Thai',zone:'Asia/Bangkok',currency:'THB',
  intro:'From the south gate, walk past a broken brick tower and a gilded hall to a lane where chickens turn over charcoal.',
  days:[
    {title:'South gate to the grill',area:'Old City',tip:'Go north on Phra Pokklao, then west on Ratchadamnoen. Cover shoulders and knees for both temples. Leave the hottest part of the day free.',stops:['gate','chedi','singh','chicken']}
  ],
  stops:[
    {id:'gate',name:'Chiang Mai Gate Market',local:'ตลาดประตูเชียงใหม่',type:'Breakfast',time:'07:30',mins:40,point:[18.78179,98.98841],
     intro:'Just inside the moat, look for the cooked food stalls. Pick one small dish for breakfast and a mango for later.',
     tip:'Each stall keeps its own hours. If the counters are closing, grab fruit and head north for the temples.',
     say:['How much is this?','อันนี้เท่าไหร่','An níi thâo rài?'],
     source:['Small House cooking school','https://thaicookingchiangmai.com/chiangmai-gate-morning-market/']},
    {id:'chedi',name:'Wat Chedi Luang',local:'วัดเจดีย์หลวงวรวิหาร',type:'Temple',time:'08:30',mins:55,point:[18.78697,98.98685],photo:'chedi',
     intro:'Walk behind the main hall. Step back until you can see both the stone serpents on the stairs and the jagged top of the stupa.',
     tip:'Take off your shoes before entering a hall. Back on Phra Pokklao, walk north to the next main junction and turn left.',
     say:['May I take a photo?','ถ่ายรูปได้ไหม','Thàai rûup dâai mǎi?'],
     source:['Old City temple walk','https://chiangmaipicks.com/guides/old-city-temple-walk-chiang-mai/']},
    {id:'singh',name:'Wat Phra Singh',local:'วัดพระสิงห์',type:'Temple',time:'09:50',mins:65,point:[18.78858,98.98138],photo:'singh',
     intro:'At the end of Ratchadamnoen, find the small Lai Kham hall. Look past the gilded columns for scenes of daily life on the walls.',
     tip:'If the hall is in use, stay outside by the gold stupas. Leave by the front gate and head south on Sam Lan Road.',
     say:['Where is Lai Kham hall?','วิหารลายคำอยู่ไหน','Wí-hǎan Laai Kham yùu nǎi?'],
     source:['Lai Kham hall & murals','https://amazingthailand.com/wat-phra-singh-in-chiang-mai']},
    {id:'chicken',name:'SP Chicken',local:'ไก่ย่างเอสพี',type:'Lunch',time:'11:15',mins:60,point:[18.7876463,98.9811872],
     intro:'Turn right into Sam Lan Soi 1 and look for the upright charcoal grill. Order roast chicken with green papaya salad and sticky rice.',
     tip:'Listings disagree on closing time. Come for lunch. Sold out? Head back to Sam Lan Road for another spot.',
     address:'9/1 ถนนสามล้าน ซอย 1 ตำบลศรีภูมิ เชียงใหม่',
     say:['Sticky rice too, please.','ขอข้าวเหนียวด้วย','Khǎaw khâao nǐao dûai.'],
     source:['SP Chicken menu & location','https://www.eatingthaifood.com/restaurants/sp-chicken-chiang-mai/']},
    {id:'sunday',name:'Sunday Walking Street',local:'ถนนคนเดินวันอาทิตย์',type:'Market',time:'18:00',mins:60,point:[18.7882073,98.9879876],photo:'sunday',
     intro:'Return to the junction near Wat Chedi Luang. This time, follow the stalls east along Ratchadamnoen toward Tha Phae Gate.',
     tip:'Sunday evenings only. Start in the middle for a shorter walk and carry small notes for snacks.',closed:[1,2,3,4,5,6],
     say:['Which way to Tha Phae Gate?','ประตูท่าแพไปทางไหน','Prà-tuu Thâa Phae pai thaang nǎi?'],
     source:['Sunday market route & timing','https://viachiangmai.com/sunday-walking-street/']}
  ]
}

const basilica = 'https://santoninodecebubasilica.org/'
export const cebu = {
  id:'cebu',name:'Cebu City',local:'Dakbayan sa Sugbo',region:'Central Visayas',country:'Philippines',
  lang:'ceb',language:'Cebuano',zone:'Asia/Manila',currency:'PHP',
  intro:'Three sides to the fort, eight to the pavilion at Magellan’s Cross. Leave time for the line at the basilica next door.',
  days:[
    {title:'From the fort to the bakery',area:'Downtown Cebu',tip:'Start at Plaza Independencia before the walls heat up. Head west to the cross. If the basilica line is long, eat first on Legaspi Street.',stops:['fort','cross','basilica','fortuna']}
  ],
  stops:[
    {id:'fort',name:'Fort San Pedro',local:'Fuerte de San Pedro',type:'History',time:'09:00',mins:40,point:[10.29261,123.90579],photo:'fort',
     intro:'Enter through the arch at Plaza Independencia. Walk the triangular walls while it’s cool, then come down to the courtyard garden.',
     tip:'Check hours and admission at the gate. In rain, skip the ramparts and head across the plaza toward Magallanes Street.',
     say:['How much is admission?','Pila ang entrada?','Pee-lah ang en-trah-dah?'],
     source:['Fort access & visitor guide','https://suroy.ph/fort-san-pedro/']},
    {id:'cross',name:'Magellan’s Cross',local:'Krus ni Magellan',type:'History',time:'10:00',mins:15,point:[10.29357,123.90196],photo:'cross',
     intro:'Find the eight-sided pavilion beside the basilica. Look up to see a baptism and the raising of the cross painted overhead.',
     tip:'Step to the edge so others can approach the cross. The basilica is just north of the pavilion.',
     say:['Where is the cross?','Asa ang krus?','Ah-sah ang kroos?'],
     source:['Basilica guide to the cross',basilica+'basilica-minore-del-santo-nino/magellans-cross/']},
    {id:'basilica',name:'Basilica del Santo Niño',local:'Basilica Minore del Santo Niño de Cebu',type:'Church',time:'10:20',mins:60,point:[10.294337,123.901881],photo:'basilica',
     intro:'Check the service board at the gate. Keep sightseeing outside during Mass. Allow extra time to queue for the Santo Niño image.',
     tip:'There’s a 10:00 Mass on Fridays and Sundays. To keep lunch on time, leave by 11:20 and return afterwards.',
     say:['Where is the line?','Asa ang pila?','Ah-sah ang pee-lah?'],
     source:['Basilica Mass & gate times',basilica+'mass-and-confession-schedules/'],window:[240,1260]},
    {id:'fortuna',name:'La Fortuna Bakery & Café',local:'La Fortuna Bakery, Legaspi St',type:'Lunch',time:'11:40',mins:60,point:[10.2952917,123.9027034],
     intro:'Follow P. Zamora Street to Legaspi Street. Check the canteen counter for a rice meal before picking up hopia pastries.',
     tip:'Hot dishes depend on the day. If only pastries are left, take a snack and look for lunch along Legaspi Street.',
     address:'7WW3+438, Legaspi Street, Cebu City',
     say:['Is there cooked rice?','Naay kan-on?','Nah-ay kahn-on?'],
     source:['Legaspi branch & diner reports','https://wanderlog.com/place/details/2368091/la-fortuna-bakery--cafe-%E8%81%8A%E6%87%89%E9%BD%8A']},
    {id:'museum',name:'Santo Niño Museum',local:'Basilica del Sto. Niño de Cebu Museum',type:'Museum',time:'13:00',mins:45,point:[10.2938869,123.9027359],
     intro:'Return to the Pilgrim Center beside the basilica. Head to the basement to see the robes and gifts offered to the Santo Niño.',
     tip:'The museum closes for lunch. Posted hours are 08:00–11:45 and 13:00–16:45 daily.',
     address:'Santo Niño Pilgrim Center, Osmeña Blvd at P. Burgos St',
     say:['Where is the museum?','Asa ang museo?','Ah-sah ang moo-seh-oh?'],
     source:['Basilica museum & hours',basilica+'basilica-minore-del-santo-nino/museum/']}
  ]
}
