const test = require('node:test')
const assert = require('node:assert/strict')
const { cities } = require('../../../side-trips/model.js')
const { experienceSummary,reportsFor } = require('../../../side-trips/evidence.js')
const { makeReport,normalizeSample,normalizeSignal,sampleFile,reviewedFile,researchText } = require('../../../side-trips/signals.js')

const url='https://youtube.com/watch?v=abcdefghijk'
const reply={url:url+'&lc=Test123',kind:'comment',summary:'I waited 20 minutes.',stance:'caution',likes:0,firsthand:true}
const channel='UC'+'a'.repeat(22)
const base={url,account:channel,description:'Day one',source:'public-feed',summary:'A walk',publishedAt:'2025-04-03T10:15:03.000Z'}
test('Only selected and reviewed personal visits count as visitor evidence',()=>{
  const group=[{kind:'visitor',stance:'mixed'},reply,{...reply,firsthand:false},{kind:'comment',stance:'positive'},
    {kind:'visitor',stance:'unreviewed'},{kind:'creator',stance:'positive',likes:99999},{kind:'lead',stance:'positive'}]
  const s=experienceSummary(group)
  assert.deepEqual([s.visits,s.issues,s.awaiting,s.remainder],[2,2,1,2])
  const filtered=reportsFor(group.map((r,i)=>({...r,city:'sapporo',stops:[i?'tv':'odori']})),cities[0],['odori'])
  assert.equal(experienceSummary(filtered).visits,1)
  assert.equal(experienceSummary([]).visits,0)
})
test('The app preserves account identity, precision, original warnings and absent measurements',()=>{
  const doc={schema:'public-signals/1',collectedAt:'2025-04-04T06:30:14.210Z',accounts:['youtube:'+channel],limits:{posts:1,replies:0},
    coverage:'One account',warnings:['Unavailable reply'],records:[base,reply],duplicates:2}
  const result=JSON.parse(researchText(sampleFile(normalizeSample(doc))))
  for(const k of Object.keys(doc).filter(k=>k!=='records'))assert.deepEqual(result[k],doc[k])
  for(const [k,v] of Object.entries(base))assert.equal(result.records[0][k],v)
  assert.equal(result.records[1].parentUrl,url)
  assert.equal(result.records[1].likes,0)
  assert.equal(result.records[1].shares,null)
  assert.deepEqual(sampleFile(normalizeSample(result)),sampleFile(normalizeSample(doc)))
})
test('Unrelated parents, contradictory provenance and forged visit flags are rejected',()=>{
  assert.throws(()=>normalizeSignal({...reply,parentUrl:url.replace('abc','aaa')}))
  assert.throws(()=>normalizeSignal({...base,firsthand:true}))
  const result=normalizeSample([{...reply,source:'public-feed'},{...base,source:'public-api'},{...base,source:'imported'},
    {...base,collectedAt:'2025-02-30'},{...base,source:'imported',claimedSource:'public-feed'}])
  assert.equal(result.records.length,1)
  assert.equal(result.records[0].claimedSource,'public-feed')
  assert.equal(result.records[0].source,'imported')
  assert.match(result.warnings.at(-1),/4 items/)
})
test('Conflicting duplicates stay one observation with one set of measurements',()=>{
  const sample=normalizeSample([{url,likes:1,shares:4,summary:'Old'},{...base,likes:2,stance:'mixed'}])
  assert.equal(sample.records.length,1)
  assert.equal(sample.records[0].likes,2)
  assert.equal(sample.records[0].shares,null)
  assert.equal(sample.meta.duplicates,1)
  assert.match(sample.warnings.at(-1),/disagree/)
})
test('Owner-selected exports contain only the current city and no raw account list',()=>{
  const obs=makeReport(reply,cities[0],'odori','note-1','2026-02-07')
  const file=reviewedFile(cities[0],[obs,{...obs,city:'kobe'},{...obs,mine:false}])
  assert.deepEqual(file.accounts,[])
  assert.equal(file.records.length,1)
  assert.equal(file.records[0].collectedAt,'2026-02-07')
  assert.match(file.records[0].place,/Sapporo/)
  assert.equal(normalizeSample(file).records[0].firsthand,true)
  assert.equal(file.records[0].parentUrl,url)
  assert.ok(!('id' in file.records[0]))
})
test('A downloaded sample must fit the reader’s byte limit, including non-ASCII text',()=>{
  assert.throws(()=>researchText({value:'日'.repeat(1400000)}),/4 MB/)
})
