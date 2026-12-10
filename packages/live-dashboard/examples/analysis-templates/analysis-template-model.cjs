// Shared by authored HTML, preview generation and numerical acceptance tests.
function createAnalysisModel() {
 const sum=(rows,k)=>rows.reduce((a,r)=>a+r[k],0), ratio=(a,b)=>b?a/b:null
 const segment=r=>r.recency<=30&&r.frequency>=10?'高价值':r.recency>120?'流失风险':r.recency>60?'待唤醒':'成长客群'
 const weights={balanced:[.30,.25,.25,.20],growth:[.15,.60,.15,.10],safe:[.15,.10,.60,.15]}
 function validate(spec,rows) {
  if(!Array.isArray(rows))throw Error('数据行格式不正确')
  const grains=new Set()
  for(const row of rows){
   for(const [key,label,type] of spec.fields) {
    if(type==='string' ? typeof row[key]!=='string'||!row[key].trim() : typeof row[key]!=='number'||!Number.isFinite(row[key])||row[key]<0||row[key]>1e12)throw Error('字段值无效：'+label)
   }
   const grain=JSON.stringify(spec.grain.map(k=>row[k]));if(grains.has(grain))throw Error('数据粒度重复：'+spec.grain.join(' / '));grains.add(grain)
   if(spec.key==='growth-attribution'&&(row.retained30>row.retained7||row.retained7>row.newUsers))throw Error('留存人数不能超过同批新增用户')
   if(spec.key==='conversion-diagnosis'&&(row.registered>row.visitors||row.cart>row.registered||row.paid>row.cart))throw Error('漏斗必须使用同一批用户且人数逐步递减')
   if(spec.key==='risk-monitoring'&&(!/^([01]\d|2[0-3]):[0-5]\d$/.test(row.time)||row.urgency>5||row.urgency<1||!['严重','高','中','低'].includes(row.severity)))throw Error('事件时间、严重度或紧急度无效')
   if(spec.key==='customer-lifecycle'&&(!['新客','活跃','沉睡','流失风险'].includes(row.stage)||!['新客','活跃','沉睡','流失风险'].includes(row.previousStage)))throw Error('生命周期阶段不在约定范围')
   if(spec.key==='multi-criteria'&&row.risk>100)throw Error('风险指数应在0到100之间')
  }
 }
 function compute(spec,source,selection='',scheme='balanced') {
  validate(spec,source)
  const all=source.map(r=>({...r,...(spec.key==='customer-lifecycle'?{segment:segment(r)}:{})}))
  const options=spec.filter?[...new Set(all.map(r=>r[spec.filter]))]:[]
  const rows=selection?all.filter(r=>r[spec.filter]===selection):all
  const m={key:spec.key,rows,options,selection,scheme};if(!rows.length)return m
  if(spec.key==='growth-attribution'){
   Object.assign(m,{previous:sum(rows,'previous'),current:sum(rows,'current'),orders:sum(rows,'orders'),newUsers:sum(rows,'newUsers')})
   m.change=m.current-m.previous;m.rate=ratio(m.change,m.previous);m.retention=ratio(sum(rows,'retained30'),m.newUsers)
   m.contributions=rows.map(r=>({...r,change:r.current-r.previous,share:ratio(r.current-r.previous,m.change)})).sort((a,b)=>Math.abs(b.change)-Math.abs(a.change))
   m.positive=m.contributions.find(r=>r.change>0);m.negative=m.contributions.find(r=>r.change<0)
  }else if(spec.key==='conversion-diagnosis'){
   m.steps=['visitors','registered','cart','paid'];m.labels=['访问','注册','加购','支付'];m.totals=m.steps.map(k=>sum(rows,k))
   m.rate=ratio(m.totals[3],m.totals[0]);m.days=ratio(rows.reduce((a,r)=>a+r.days*r.paid,0),m.totals[3])
   m.loss=m.steps.slice(1).map((k,i)=>({label:m.labels[i]+' → '+m.labels[i+1],value:m.totals[i]-m.totals[i+1],rate:ratio(m.totals[i+1],m.totals[i])})).sort((a,b)=>b.value-a.value)
   m.weakest=[...rows].filter(r=>r.visitors>0).sort((a,b)=>a.paid/a.visitors-b.paid/b.visitors)[0]
  }else if(spec.key==='risk-monitoring'){
   m.loss=sum(rows,'loss');m.severe=rows.filter(r=>r.severity==='严重').length;m.open=rows.filter(r=>r.recovery===0).length
   const closed=rows.filter(r=>r.recovery>0);m.recovery=ratio(sum(closed,'recovery'),closed.length)
   m.priority=rows.map(r=>({...r,priority:r.impact*r.urgency})).sort((a,b)=>b.priority-a.priority)
   m.timeline=[...rows].sort((a,b)=>a.time.localeCompare(b.time));m.bins=Array.from({length:24},(_,hour)=>rows.filter(r=>Number(r.time.slice(0,2))===hour).length)
  }else if(spec.key==='customer-lifecycle'){
   m.spend=sum(rows,'spend');m.arpu=m.spend/rows.length;m.high=rows.filter(r=>r.segment==='高价值').length;m.sleep=rows.filter(r=>r.recency>60).length
   m.segments=['高价值','成长客群','待唤醒','流失风险'].map(label=>{const group=rows.filter(r=>r.segment===label);return {label,count:group.length,spend:sum(group,'spend'),arpu:ratio(sum(group,'spend'),group.length)}})
   m.stages=['新客','活跃','沉睡','流失风险'];m.transitions=m.stages.map(from=>m.stages.map(to=>rows.filter(r=>r.previousStage===from&&r.stage===to).length))
   m.atRisk=rows.filter(r=>r.previousStage==='活跃'&&['沉睡','流失风险'].includes(r.stage)).length
  }else if(spec.key==='regional-flow'){
   m.orders=sum(rows,'orders');m.hours=ratio(rows.reduce((a,r)=>a+r.orders*r.hours,0),m.orders)
   m.regions=[...new Set(rows.map(r=>r.destination))].map(label=>{const group=rows.filter(r=>r.destination===label);const current=sum(group,'orders'),previous=sum(group,'previous');return {label,current,previous,change:ratio(current-previous,previous)}})
   m.declining=m.regions.filter(r=>r.current<r.previous).length
   m.flows=[...rows].sort((a,b)=>b.orders-a.orders).map(r=>{const reverse=all.find(o=>o.origin===r.destination&&o.destination===r.origin);return {...r,balance:reverse?ratio(Math.min(r.orders,reverse.orders),Math.max(r.orders,reverse.orders)):null}})
  }else if(spec.key==='multi-criteria'){
   const keys=['roi','reach','risk','days'],w=weights[scheme]||weights.balanced
   const bounds=keys.map(k=>[Math.min(...rows.map(r=>r[k])),Math.max(...rows.map(r=>r[k]))])
   m.scores=rows.map(r=>{const scores=keys.map((k,i)=>{const [lo,hi]=bounds[i];return hi===lo?50:100*(i>1?hi-r[k]:r[k]-lo)/(hi-lo)});return {...r,scores,total:scores.reduce((a,v,i)=>a+v*w[i],0),dominated:rows.some(other=>other.roi>=r.roi&&other.reach>=r.reach&&(other.roi>r.roi||other.reach>r.reach))}}).sort((a,b)=>b.total-a.total)
   m.frontier=m.scores.filter(r=>!r.dominated).sort((a,b)=>a.roi-b.roi);m.weights=w;m.cost=sum(rows,'cost');m.cpa=ratio(m.cost,sum(rows,'conversions'))
   m.rankings=Object.keys(weights).map(name=>({name,winner:[...rows].map(r=>{const scores=keys.map((k,i)=>{const [lo,hi]=bounds[i];return hi===lo?50:100*(i>1?hi-r[k]:r[k]-lo)/(hi-lo)});return {option:r.option,total:scores.reduce((a,v,i)=>a+v*weights[name][i],0)}}).sort((a,b)=>b.total-a.total)[0]}))
  }
  return m
 }
 return {compute,validate,segment,weights}
}
module.exports={createAnalysisModel}
