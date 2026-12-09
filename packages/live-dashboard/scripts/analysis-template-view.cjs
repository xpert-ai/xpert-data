// Escaped, self-contained SVG/HTML rendering. No CDN and no embedded business rows.
function createAnalysisView() {
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
 const number=(v,d=0)=>v==null?'—':Number(v).toLocaleString('zh-CN',{maximumFractionDigits:d})
 const pct=v=>v==null?'—':number(v*100,1)+'%', money=v=>v==null?'—':'¥'+number(v,0)
 const colors=['var(--chart-1,#167c70)','var(--chart-2,#7562ca)','var(--chart-3,#ce8540)','var(--chart-4,#ba4760)','var(--chart-5,#3688a3)','var(--chart-6,#6d7f8e)']
 const svg=(title,body,h=280)=>`<svg role="img" aria-label="${esc(title)}" viewBox="0 0 560 ${h}"><title>${esc(title)}</title>${body}</svg>`
 const txt=(x,y,text,anchor='start',cls='')=>`<text x="${x}" y="${y}" text-anchor="${anchor}" class="${cls}">${esc(text)}</text>`
 const rect=(x,y,w,h,color,rx=3)=>`<rect x="${x}" y="${y}" width="${Math.max(0,w)}" height="${Math.max(0,h)}" rx="${rx}" fill="${color}"/>`
 const line=(x1,y1,x2,y2,color='var(--rule)')=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}"/>`
 const card=(title,hint,body,cls='')=>`<section class="panel ${cls}"><div class="panel-heading"><h2>${esc(title)}</h2><p>${esc(hint)}</p></div>${body}</section>`
 const table=(headers,rows)=>`<div class="table-scroll"><table><thead><tr>${headers.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
 const kpi=(label,value,note)=>`<div class="kpi"><span>${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(note)}</small></div>`
 const notes=items=>`<div class="insights">${items.map(([label,value])=>`<div><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join('')}</div>`
 function bars(items,{signed=false,format=number}={}){
  const max=Math.max(1,...items.map(r=>Math.abs(r.value))),zero=signed?290:142,width=signed?155:300
  return svg('数值比较',items.map((r,i)=>{const y=22+i*36,w=Math.abs(r.value)/max*width;return txt(8,y+15,r.label)+rect(r.value<0?zero-w:zero,y,w,21,r.value<0?'var(--negative,#bc4456)':colors[i%colors.length])+txt(548,y+15,format(r.value),'end')}).join('')+line(zero,10,zero,items.length*36+10),Math.max(120,items.length*36+22))
 }
 function scatter(rows,{x,y,size,label,color,xLabel,yLabel,frontier=[],yMax}) {
  const maxX=Math.max(1,...rows.map(r=>r[x]))*1.12,maxY=yMax||Math.max(1,...rows.map(r=>r[y]))*1.15,maxSize=Math.max(1,...rows.map(r=>r[size]||1))
  const cx=v=>55+v/maxX*450,cy=v=>246-v/maxY*200
  let body=[0,.5,1].map(t=>line(55,246-t*200,520,246-t*200)+txt(48,250-t*200,number(maxY*t,1),'end')+txt(cx(maxX*t),264,number(maxX*t),'middle')).join('')
  body+=txt(290,290,xLabel,'middle')+txt(55,18,yLabel)
  if(frontier.length>1)body+=`<polyline points="${frontier.map(r=>`${cx(r[x])},${cy(r[y])}`).join(' ')}" fill="none" stroke="#7562ca" stroke-dasharray="4 4"/>`
  body+=rows.map((r,i)=>`<circle cx="${cx(r[x])}" cy="${cy(r[y])}" r="${Math.max(2,Math.sqrt((r[size]||0)/maxSize)*15)}" fill="${color(r,i)}" opacity=".8"><title>${esc(r[label])}: ${esc(xLabel)} ${number(r[x],2)} · ${esc(yLabel)} ${number(r[y],2)}</title></circle>`+(rows.length<=12?txt(cx(r[x]),cy(r[y])+3,i+1,'middle'):'')).join('')
  return svg(xLabel+' / '+yLabel,body,305)+(rows.length<=12?`<div class="legend">${rows.map((r,i)=>`<span>${i+1} · ${esc(r[label])}</span>`).join('')}</div>`:'')
 }
 function render(spec,m){
  if(!m.rows.length)return '<div class="empty">当前筛选没有数据，请切换筛选条件。</div>'
  let metrics='',panels='',summary=[],details=[];const r=m.rows
  if(m.key==='growth-attribution'){
   metrics=kpi('本期销售额',money(m.current),'上期 '+money(m.previous))+kpi('净增长',money(m.change),'环比 '+pct(m.rate))+kpi('本期订单',number(m.orders),'客单价 '+money(m.orders?m.current/m.orders:null))+kpi('30天新增留存',pct(m.retention),number(m.newUsers)+' 位新增用户')
   panels=card('渠道增量归因','条长为增量绝对值；左侧拖累，右侧驱动。',bars(m.contributions.map(x=>({label:x.channel,value:x.change})),{signed:true,format:money}),'wide')
   panels+=card('新增用户留存质量','同一渠道新增用户，比较第7天与第30天留存。',`<div class="heatmap"><div class="heat-row"><b>渠道</b><b>第7天</b><b>第30天</b></div>${r.map(x=>`<div class="heat-row"><span>${esc(x.channel)}</span>${['retained7','retained30'].map(k=>`<span class="heat" style="--strength:${x.newUsers?x[k]/x.newUsers:0}">${pct(x.newUsers?x[k]/x.newUsers:null)}</span>`).join('')}</div>`).join('')}</div>`)
   summary=[['最大正向贡献',m.positive?m.positive.channel+' '+money(m.positive.change):'无正向增量'],['最大负向贡献',m.negative?m.negative.channel+' '+money(m.negative.change):'无负向增量'],['分析提示','结合留存与获客成本核查增长质量；贡献拆解不代表因果。']]
   details=[['渠道','上期销售额','本期销售额','增量','占净增量','30天留存'],m.contributions.map(x=>[x.channel,money(x.previous),money(x.current),money(x.change),pct(x.share),pct(x.newUsers?x.retained30/x.newUsers:null)])]
  }else if(m.key==='conversion-diagnosis'){
   metrics=kpi('整体转化',pct(m.rate),'支付 / 访问')+kpi('访问人数',number(m.totals[0]),'同一批去重用户')+kpi('支付人数',number(m.totals[3]),'完成末步的用户')+kpi('平均转化时间',number(m.days,1)+' 天','按支付人数加权')
   const max=Math.max(1,...r.map(x=>x.visitors))
   panels=card('分渠道漏斗矩阵','条长使用统一人数刻度；百分比为相对上一步。',`<div class="table-scroll"><table class="funnel"><thead><tr><th>渠道</th>${m.labels.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${r.map(x=>`<tr><th>${esc(x.channel)}</th>${m.steps.map((k,i)=>`<td><b>${number(x[k])}</b><small>${i?pct(x[m.steps[i-1]]?x[k]/x[m.steps[i-1]]:null):'入口'}</small><i style="width:${x[k]/max*100}%"></i></td>`).join('')}</tr>`).join('')}</tbody></table></div>`)
   panels+=card('流失人数优先级','按人数排序，避免只看最高流失率。',bars(m.loss.map(x=>({label:x.label,value:x.value}))))
   summary=[['首先核查',m.loss[0].label+'，流失 '+number(m.loss[0].value)+' 人'],['整体转化最低渠道',m.weakest?m.weakest.channel+' '+pct(m.weakest.paid/m.weakest.visitors):'无有效访问'],['分析提示','比较入口质量与路径摩擦，再通过实验验证改善效果。']]
   details=[['环节','上步人数','本步人数','转化率','流失人数'],m.steps.slice(1).map((k,i)=>[m.labels[i]+' → '+m.labels[i+1],number(m.totals[i]),number(m.totals[i+1]),pct(m.totals[i]?m.totals[i+1]/m.totals[i]:null),number(m.totals[i]-m.totals[i+1])])]
  }else if(m.key==='risk-monitoring'){
   metrics=kpi('严重事件',number(m.severe),'共 '+r.length+' 个事件')+kpi('未恢复事件',number(m.open),'恢复时间为0')+kpi('潜在损失',money(m.loss),'估算敞口，非实际损失')+kpi('平均恢复',number(m.recovery,1)+' 分钟','仅统计已恢复事件')
   const peak=Math.max(1,...m.bins),density=svg('24小时异常密度',m.bins.map((v,i)=>rect(8+i*22,44-v/peak*34,17,v/peak*34,v===peak?'var(--negative,#bc4456)':'#d1d8e0')+(i%6===0?txt(8+i*22,62,String(i).padStart(2,'0')+':00'):'' )).join(''),70)
   panels=card('异常时间线','上方按小时计数；下方按发生时间排列。',density+`<ol class="timeline">${m.timeline.map(x=>`<li><time>${esc(x.time)}</time><i class="dot" style="background:${x.severity==='严重'?'var(--negative,#bc4456)':'#ce8540'}"></i><b>${esc(x.event)}</b><span>${esc(x.severity)} · ${x.recovery?'已恢复':'待处理'}</span></li>`).join('')}</ol>`)
   panels+=card('影响面 × 紧急度','气泡面积表示潜在损失；完整数值见台账。',scatter(r,{x:'impact',y:'urgency',size:'loss',label:'event',color:x=>x.severity==='严重'?'var(--negative,#bc4456)':'#ce8540',xLabel:'影响用户数',yLabel:'紧急度（1–5）',yMax:5}))
   summary=[['优先核查',m.priority[0].event+' · 优先值 '+number(m.priority[0].priority)],['未恢复事件',number(m.open)+' 个，结合当前影响确认处置顺序'],['口径','同一用户可能涉及多个事件，不对事件影响人数直接求和。']]
   details=[['事件','时间','严重度','影响人数','紧急度','潜在损失','恢复分钟','优先值'],m.priority.map(x=>[x.event,x.time,x.severity,number(x.impact),x.urgency,money(x.loss),x.recovery||'未恢复',number(x.priority)])]
  }else if(m.key==='customer-lifecycle'){
   metrics=kpi('观察客户',number(r.length),'完整180天观察集')+kpi('高价值客户',number(m.high),pct(m.high/r.length)+' 的客户')+kpi('人均消费',money(m.arpu),'180天消费额 / 客户数')+kpi('超过60天未购',number(m.sleep),'待唤醒与流失风险')
   const groups=['高价值','成长客群','待唤醒','流失风险']
   panels=card('RFM 客群分布','横轴越左购买越近期；气泡面积表示购买频次。',scatter(r,{x:'recency',y:'spend',size:'frequency',label:'customer',color:x=>colors[groups.indexOf(x.segment)],xLabel:'距最近购买天数 R',yLabel:'180天消费额 M（元）'})+`<div class="legend">${groups.map((x,i)=>`<span><i style="background:${colors[i]}"></i>${x}</span>`).join('')}</div>`)
   panels+=card('生命周期迁移矩阵','行=上期，列=本期。每行百分比的分母是该上期阶段客户数。',`<div class="table-scroll"><table class="matrix"><thead><tr><th>上期 → 本期</th>${m.stages.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${m.transitions.map((row,i)=>{const total=row.reduce((a,b)=>a+b,0);return `<tr><th>${m.stages[i]}</th>${row.map(n=>`<td class="heat" style="--strength:${total?n/total:0}"><b>${n}</b><small>${pct(total?n/total:null)}</small></td>`).join('')}</tr>`}).join('')}</tbody></table></div>`)
   summary=[['活跃转入沉睡或流失风险',number(m.atRisk)+' 位客户'],['下一步','先核查高价值客群的购买间隔，再按人群价值设计触达实验。'],['分析口径','RFM消费额与迁移使用同一完整客户集，避免把样本占比当全量。']]
   panels+=card('客群特征对比','规则分群便于解释；可用自己的完整客户集替换。',table(['客群','客户数','消费额','人均消费'],m.segments.map(x=>[x.label,number(x.count),money(x.spend),money(x.arpu)])),'wide')
   details=[['匿名客户','R 天','F 次','M 元','客群','上期阶段','本期阶段'],r.map(x=>[x.customer,x.recency,x.frequency,money(x.spend),x.segment,x.previousStage,x.stage])]
  }else if(m.key==='regional-flow'){
   metrics=kpi('目的区域',number(m.regions.length),'按收货区域汇总')+kpi('总订单量',number(m.orders),'所选入向线路合计')+kpi('加权履约时长',number(m.hours,1)+' 小时','按订单量加权')+kpi('负增长区域',number(m.declining),'与上期订单数比较')
   const max=Math.max(1,...m.regions.map(x=>x.current))
   panels=card('目的区域等面积瓦片','颜色表示订单量；红框为负增长，不表示地理面积密度。',`<div class="tiles">${m.regions.map(x=>`<div class="tile ${x.current<x.previous?'decline':''}" style="--strength:${x.current/max}"><b>${esc(x.label)}</b><strong>${number(x.current)}</strong><small>环比 ${pct(x.change)}</small></div>`).join('')}</div>`)
   panels+=card('主要履约线路','排序按订单量；往返均衡度需完整源数据中的返向线路。',bars(m.flows.slice(0,8).map(x=>({label:x.origin+' → '+x.destination,value:x.orders}))))
   const slow=[...m.flows].sort((a,b)=>b.hours-a.hours)[0]
   summary=[['时效较慢线路',slow.origin+' → '+slow.destination+' · '+number(slow.hours,1)+' 小时'],['运力分析','低往返均衡度线路可核查前置仓需求，高均衡度线路可核查运力复用。'],['数据边界','缺少返向记录时均衡度显示未知，不视为零流量。']]
   details=[['发货 → 收货','本期订单','上期订单','环比','履约小时','往返均衡度'],m.flows.map(x=>[x.origin+' → '+x.destination,number(x.orders),number(x.previous),pct(x.previous?(x.orders-x.previous)/x.previous:null),number(x.hours,1),x.balance===null?'未知':pct(x.balance)])]
  }else if(m.key==='multi-criteria'){
   metrics=kpi('候选方案',number(r.length),'同一评估周期')+kpi('投放成本合计',money(m.cost),'候选方案观测成本')+kpi('整体转化成本',money(m.cpa),'总成本 / 总转化人数')+kpi('二维非支配方案',number(m.frontier.length),'仅比较 ROI 与覆盖')
   panels=card('ROI 与覆盖的帕累托边界','紫色为非支配方案，灰色为二维被支配；虚线连接边界。',scatter(m.scores,{x:'roi',y:'reach',size:'cost',label:'option',color:x=>x.dominated?'#b7bec9':'#7562ca',xLabel:'ROI（倍）',yLabel:'覆盖人数',frontier:m.frontier}))
   panels+=card('加权评分矩阵','单项0–100分，风险与起量天数越低分越高。',`<div class="table-scroll"><table class="matrix"><thead><tr><th>方案</th>${['ROI','覆盖','风险','起量'].map((k,i)=>`<th>${k}<small>${pct(m.weights[i])}</small></th>`).join('')}<th>总分</th></tr></thead><tbody>${m.scores.map(x=>`<tr><th>${esc(x.option)}</th>${x.scores.map(n=>`<td class="heat" style="--strength:${n/100}">${number(n,1)}</td>`).join('')}<td><b>${number(x.total,1)}</b></td></tr>`).join('')}</tbody></table></div>`)
   panels+=card('权重敏感性','改变业务偏好会改变排名；点击顶部权重方案可重算整张评分矩阵。',notes(m.rankings.map(x=>[({balanced:'均衡',growth:'覆盖优先',safe:'风险优先'})[x.name],x.winner.option+' · '+number(x.winner.total,1)+' 分'])),'wide')
   summary=[['当前权重第一名',m.scores[0].option+' · '+number(m.scores[0].total,1)+' 分'],['二维边界',m.frontier.map(x=>x.option).join('、')],['决策提示','归一化结果依赖候选集；先确认指标、权重和约束，再形成投放决策。']]
   details=[['方案','ROI','覆盖人数','风险指数↓','起量天数↓','观测成本','转化人数','二维状态'],m.scores.map(x=>[x.option,number(x.roi,2),number(x.reach),x.risk,x.days,money(x.cost),number(x.conversions),x.dominated?'被支配':'非支配'])]
  }
  panels+=card('分析结论与下一步','结论随当前数据与筛选重新计算。',notes(summary),'wide')
  return `<div class="kpis">${metrics}</div><div class="panels">${panels}</div><details class="panel details"><summary>查看分析明细 · ${details[1].length} 行</summary>${table(...details)}</details><footer>${esc(spec.method)}</footer>`
 }
 return {render,esc}
}
module.exports={createAnalysisView}
