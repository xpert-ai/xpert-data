const {test}=require('node:test'),assert=require('node:assert/strict')
const {templates}=require('../examples/analysis-templates/analysis-template-content.cjs'),{createAnalysisModel}=require('../examples/analysis-templates/analysis-template-model.cjs')
const model=createAnalysisModel(),rows=s=>s.rows.map(row=>Object.fromEntries(s.fields.map(([key],i)=>[key,row[i]])))
const spec=key=>templates.find(s=>s.key===key),calc=(key,filter='',scheme)=>model.compute(spec(key),rows(spec(key)),filter,scheme)
test('growth reconciles signed contributions and uses the same new-user cohort for retention',()=>{
 const m=calc('growth-attribution');assert.equal(m.previous,3500000);assert.equal(m.current,3980000);assert.equal(m.change,480000)
 assert.equal(m.contributions.reduce((n,r)=>n+r.change,0),m.change);assert.equal(m.negative.channel,'合作分销');assert.equal(m.retention,5888/18100)
 const filtered=calc('growth-attribution','合作分销');assert.equal(filtered.change,-120000);assert.equal(filtered.retention,.2)
})
test('channel funnel loss telescopes and zero denominators remain undefined',()=>{
 const m=calc('conversion-diagnosis');assert.equal(m.totals[0],362000);assert.equal(m.totals[3],30700)
 assert.equal(m.loss.reduce((n,r)=>n+r.value,0),331300);assert.equal(m.loss[0].label,'访问 → 注册');assert.equal(m.weakest.channel,'移动网页')
 const s=spec('conversion-diagnosis'),zero=rows(s).map(r=>({...r,visitors:0,registered:0,cart:0,paid:0}))
 assert.equal(model.compute(s,zero).rate,null);assert.throws(()=>model.compute(s,[{...zero[0],paid:1}]),/递减/)
})
test('risk recovery excludes unresolved events, severity filter changes all aggregates',()=>{
 const m=calc('risk-monitoring');assert.equal(m.loss,526000);assert.equal(m.recovery,31);assert.equal(m.open,2);assert.equal(m.severe,3)
 assert.equal(m.priority[0].event,'支付响应超时');assert.equal(m.bins[9],3)
 const f=calc('risk-monitoring','严重');assert.equal(f.rows.length,3);assert.equal(f.open,1);assert.equal(f.recovery,44)
})
test('RFM and migration use exactly the same 48 customers',()=>{
 const m=calc('customer-lifecycle');assert.equal(m.rows.length,48);assert.equal(m.high,12);assert.equal(m.sleep,24)
 assert.equal(m.transitions.flat().reduce((a,b)=>a+b,0),48);assert.equal(m.segments.reduce((a,b)=>a+b.count,0),48)
 const f=calc('customer-lifecycle','待唤醒');assert.equal(f.rows.length,12);assert.equal(f.atRisk,12)
})
test('regional direction and missing reverse routes are not conflated',()=>{
 const m=calc('regional-flow');assert.equal(m.orders,442000);assert.equal(m.declining,5)
 const s=spec('regional-flow'),f=model.compute(s,[{origin:'A',destination:'B',orders:30,previous:20,hours:8}]);assert.equal(f.flows[0].balance,null)
 const filtered=calc('regional-flow','广东');assert.equal(filtered.orders,18000);assert.equal(filtered.flows[0].balance,18000/53000)
})
test('Pareto domination, reversed criteria and weights are independently checkable',()=>{
 const m=calc('multi-criteria');assert.equal(m.frontier.length,4);assert.equal(m.scores[0].option,'会员运营')
 assert.equal(m.scores.find(x=>x.option==='达人合作').scores[2],0);assert.equal(m.scores.find(x=>x.option==='会员运营').scores[2],100)
 assert.equal(calc('multi-criteria','','growth').scores[0].option,'开屏曝光');assert.ok(m.scores.find(x=>x.option==='关键词搜索').dominated)
 const s=spec('multi-criteria'),same=rows(s).slice(0,1);assert.equal(model.compute(s,same).scores[0].total,50)
})
test('bad grain, missing fields and invalid values fail visibly instead of rendering misleading totals',()=>{
 for(const s of templates){const data=rows(s);assert.throws(()=>model.compute(s,[data[0],data[0]]),/粒度重复/);const missing={...data[0]};delete missing[s.fields[1][0]];assert.throws(()=>model.compute(s,[missing]),/字段值无效/);assert.equal(model.compute(s,[]).rows.length,0)}
})
