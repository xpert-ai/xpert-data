const {test}=require('node:test'),assert=require('node:assert/strict'),{createRequire}=require('node:module')
const {JSDOM,VirtualConsole}=createRequire(require.resolve('jest-environment-jsdom'))('jsdom')
function hotelFixture() {
 const pack=require('../examples/hotel-operations/package.cjs').buildPackage()
 const template=pack.resources.find(r=>r.kind==='analysis-template'),data=pack.resources.find(r=>r.kind==='public-dataset')
 return {html:pack.blobs.get(template.assets[0].sha256).toString(),rows:JSON.parse(pack.blobs.get(data.assets[0].sha256))}
}
test('hotel document updates every aggregate, clears stale values, and restores full data after filters',async t=>{
 const {rows,html}=hotelFixture()
 let receive;const errors=[],console=new VirtualConsole();console.on('jsdomError',e=>errors.push(e.message))
 const dataset={rows,completeness:{truncated:false,scope:'full_query_result',totalAccuracy:'exact'},freshness:{sourceFetchedAt:'2026-11-06T00:00:00Z'}}
 const dom=new JSDOM(html,{runScripts:'dangerously',virtualConsole:console,beforeParse(w){w.xpertLiveArtifact={ready:async()=>({theme:'light',bindingIds:['bookings'],defaults:{}}),subscribe:(id,fn)=>{assert.equal(id,'bookings');receive=fn},query:async()=>receive(dataset)}}})
 t.after(()=>dom.window.close());await new Promise(resolve=>setTimeout(resolve,0))
 const d=dom.window.document,value=id=>d.getElementById(id).textContent
 function set(id,value){d.getElementById(id).value=value;d.getElementById(id).dispatchEvent(new dom.window.Event('change'))}
 assert.equal(value('total'),'720');assert.equal(value('value'),'336,199');assert.equal(d.querySelectorAll('#rows tr').length,100)
 set('channel','Direct');assert.equal(value('total'),'240');assert.equal(value('retained'),'187')
 set('hotel','City Hotel');assert.equal(value('total'),'120');assert.equal(d.querySelectorAll('.channel-row').length,1);assert.equal(d.querySelector('.channel-row b').textContent,'21.7%');assert.match(d.querySelector('#plot-month circle title').textContent,/2024-01/)
 set('from','2025-01-01');assert.equal(value('total'),'0');assert.equal(value('cancel'),'—');assert.equal(d.querySelectorAll('#rows tr').length,0)
 set('to','2024-01-01');assert.equal(value('total'),'—');assert.match(value('error'),/开始日期/)
 set('from','');set('to','');set('hotel','');set('channel','');assert.equal(value('total'),'720');assert.equal(value('value'),'336,199')
 receive({...dataset,completeness:{...dataset.completeness,truncated:true}});assert.equal(value('total'),'—');assert.equal(d.querySelectorAll('#plot-month circle').length,0)
 receive(dataset);assert.equal(value('total'),'720');assert.equal(d.querySelectorAll('#plot-month circle').length,12)
 assert.deepEqual(errors,[])
})
