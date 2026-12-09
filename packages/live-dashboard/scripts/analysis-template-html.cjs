const {createAnalysisModel}=require('./analysis-template-model.cjs')
const {createAnalysisView}=require('./analysis-template-view.cjs')
const css=`
:root{color-scheme:light dark;--bg:#fff;--ink:#182633;--muted:#6c7b89;--panel:#fff;--soft:#f5f8fa;--rule:#e4e9ed;--accent:#167c70;--heat:#d7ebe7}
[hidden]{display:none!important}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-variant-numeric:tabular-nums}main{max-width:1440px;padding:32px 40px;margin:auto}h1{font-size:28px;line-height:1.25;margin:8px 0}header p{color:var(--muted);margin:6px 0 18px}.eyebrow{font-size:10px;letter-spacing:.14em;color:var(--accent);font-weight:700}.badge{margin-left:12px;letter-spacing:0;padding:3px 7px;border:1px solid var(--rule);border-radius:5px}.toolbar{display:flex;align-items:center;gap:12px;margin:18px 0 24px;flex-wrap:wrap}label{font-size:12px;color:var(--muted);display:flex;align-items:center;gap:8px}button,select{font:inherit;color:var(--ink);background:var(--panel);border:1px solid var(--rule);border-radius:7px;padding:7px 12px}button{cursor:pointer}button:hover{background:var(--soft)}:focus-visible{outline:2px solid var(--accent);outline-offset:3px}.status{font-size:12px;color:var(--muted);margin-left:auto}.error{color:#bc4456}.kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:24px}.kpi{background:var(--soft);border-left:3px solid var(--accent);padding:15px 18px}.kpi span,.kpi small{display:block;color:var(--muted);font-size:11px}.kpi strong{display:block;font-size:26px;line-height:1.3;letter-spacing:-.04em;margin:5px 0}.panels{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;align-items:start}.panel{border:1px solid var(--rule);border-radius:10px;padding:20px;min-width:0;background:var(--panel)}.wide{grid-column:1/-1}.panel-heading{margin-bottom:18px}.panel h2{font-size:15px;margin:0 0 5px}.panel p{font-size:11px;color:var(--muted);margin:0}svg{display:block;width:100%;height:auto;overflow:visible}svg text{fill:var(--muted);font-size:10px}table{width:100%;border-collapse:collapse;font-size:12px}td,th{padding:10px 8px;text-align:right;border-bottom:1px solid var(--rule);white-space:nowrap}th{color:var(--muted);font-weight:500}th:first-child,td:first-child{text-align:left}tbody tr:last-child td,tbody tr:last-child th{border-bottom:0}.table-scroll{overflow:auto}small{display:block;font-size:10px;color:var(--muted)}.heat-row{display:grid;grid-template-columns:1.3fr 1fr 1fr;gap:6px;margin:6px 0;align-items:center;font-size:12px}.heat-row>*{padding:8px}.heat{background:color-mix(in srgb,var(--accent) calc(var(--strength)*65%),var(--soft));color:var(--ink);border-radius:4px;text-align:center}.heat small{color:inherit;opacity:.8}.funnel td{min-width:70px;position:relative;padding-bottom:18px}.funnel i{position:absolute;left:4px;bottom:5px;background:var(--accent);height:5px;border-radius:2px}.matrix{border-spacing:4px;border-collapse:separate}.matrix td{border:0;min-width:48px}.insights>div{display:flex;justify-content:space-between;align-items:baseline;gap:24px;padding:10px 0;border-bottom:1px solid var(--rule);font-size:12px}.insights>div:last-child{border:0}.insights span{color:var(--muted);flex-shrink:0}.insights strong{text-align:right;font-weight:600}.timeline{list-style:none;padding:0;margin:10px 0}.timeline li{display:flex;gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid var(--rule);font-size:11px}.timeline time{color:var(--muted)}.timeline span{margin-left:auto;color:var(--muted)}.dot{width:7px;height:7px;border-radius:50%;flex-shrink:0}.legend{display:flex;gap:14px;flex-wrap:wrap;font-size:10px;color:var(--muted)}.legend i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px}.tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.tile{padding:15px 8px;text-align:center;border:1px solid transparent;border-radius:5px;background:color-mix(in srgb,var(--accent) calc(var(--strength)*50%),var(--soft));font-size:12px}.tile strong{display:block;font-size:16px}.tile.decline{border:2px solid #bc4456}.tile small{color:inherit;opacity:.8}.details{margin-top:20px}.details summary{cursor:pointer;font-size:13px;font-weight:600}.details[open] summary{margin-bottom:18px}footer{font-size:11px;color:var(--muted);margin:20px 0;line-height:1.8}.empty{padding:70px;text-align:center;color:var(--muted)}
@media(prefers-color-scheme:dark){:root{--bg:#101820;--ink:#e0e9f0;--muted:#a2b2bf;--panel:#151f29;--soft:#1b2834;--rule:#2b3b49;--accent:#69baab;--heat:#244a45}}:root[data-theme=dark]{--bg:#101820;--ink:#e0e9f0;--muted:#a2b2bf;--panel:#151f29;--soft:#1b2834;--rule:#2b3b49;--accent:#69baab}:root[data-theme=light]{--bg:#fff;--ink:#182633;--muted:#6c7b89;--panel:#fff;--soft:#f5f8fa;--rule:#e4e9ed;--accent:#167c70}
@media(max-width:800px){main{padding:24px}.panels{grid-template-columns:1fr}.kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.kpi strong{font-size:23px}.panel{padding:16px}.wide{grid-column:auto}}@media(max-width:480px){main{padding:16px}h1{font-size:23px}.kpis{gap:8px}.kpi{padding:12px}.kpi strong{font-size:21px}.insights>div{display:block}.insights strong{display:block;text-align:left;margin-top:5px}.tiles{grid-template-columns:repeat(3,minmax(0,1fr))}.status{margin-left:0;width:100%}.timeline{overflow:auto}}
`
function boot(spec,createModel,createView){
 const model=createModel(),view=createView(),status=document.getElementById('status'),panels=document.getElementById('panels'),filter=document.getElementById('filter'),scheme=document.getElementById('scheme')
 let source=[],selection='',schemeValue='balanced',input,unsub
 const fail=error=>{panels.replaceChildren();status.textContent='无法显示分析：'+(error.message||String(error));status.classList.add('error');document.body.dataset.state='error'}
 const draw=()=>{try{panels.innerHTML=view.render(spec,model.compute(spec,source,selection,schemeValue));document.body.dataset.state=source.length?'ready':'empty'}catch(error){fail(error)}}
 filter.addEventListener('change',()=>{selection=filter.value;draw()});scheme.addEventListener('change',()=>{schemeValue=scheme.value;draw()})
 async function start(){
  const context=JSON.parse(document.getElementById('xpert-template-context').textContent),live=window.xpertLiveArtifact
  input=context.inputs.data;if(!input||!live)throw Error('缺少授权的数据绑定')
  document.getElementById('title').textContent=context.title||spec.title;document.title=context.title||spec.title
  document.getElementById('badge').textContent=input.synthetic?'合成演示数据':'已授权数据'
  document.getElementById('filter-label').hidden=!spec.filter;document.getElementById('scheme-label').hidden=spec.key!=='multi-criteria'
  document.getElementById('filter-name').textContent=spec.filterLabel
  unsub=live.subscribe(input.bindingId,dataset=>{
   try{
    // Never present a sample/truncated response as a full-population analysis.
    if(!dataset.completeness||dataset.completeness.truncated||dataset.completeness.scope!=='full_query_result')throw Error('需要完整结果；当前为截断或局部数据，请缩小数据范围后重试')
    const next=dataset.rows.map(row=>Object.fromEntries(spec.fields.map(([key,label,type])=>{
     const field=input.fields[key];if(!field)throw Error('缺少字段映射：'+label)
     return [key,row[field]]
    })))
    model.validate(spec,next);source=next
    const options=model.compute(spec,source).options
    if(!options.includes(selection))selection=''
    filter.replaceChildren(new Option('全部',''),...options.map(value=>new Option(value,value)));filter.value=selection
    status.classList.remove('error');status.textContent='已更新 · '+source.length+' 行 · 筛选作用于完整结果';draw()
   }catch(error){fail(error)}
  })
  const ready=await live.ready();if(ready.theme==='dark'||ready.theme==='light')document.documentElement.dataset.theme=ready.theme
  document.getElementById('refresh').addEventListener('click',async()=>{status.textContent='刷新中…';try{await live.refresh(input.bindingId)}catch(error){fail(error)}})
  await live.query(input.bindingId,{})
 }
 window.addEventListener('pagehide',()=>{if(typeof unsub==='function')unsub()},{once:true})
 start().catch(fail)
}
function html(spec){
 const {rows,...metadata}=spec, safe=JSON.stringify(metadata).replace(/</g,'\\u003c')
 return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="xpert-theme-contract" content="analysis-v1"><meta name="viewport" content="width=device-width,initial-scale=1"><title>分析看板</title><style>${css}</style></head><body data-state="loading"><main><header><div class="eyebrow">XPERT ANALYSIS <span id="badge" class="badge"></span></div><h1 id="title"></h1><p>${createAnalysisView().esc(spec.subtitle)}</p></header><div class="toolbar"><label id="filter-label"><span id="filter-name"></span><select data-dashboard-presentation id="filter" aria-label="筛选数据"></select></label><label id="scheme-label">权重方案<select data-dashboard-presentation id="scheme" aria-label="权重方案"><option value="balanced">均衡</option><option value="growth">覆盖优先</option><option value="safe">风险优先</option></select></label><button id="refresh" type="button">刷新数据</button><span id="status" class="status" role="status" aria-live="polite">正在读取授权数据…</span></div><div id="panels"></div></main><script>(${boot.toString()})(${safe},${createAnalysisModel.toString()},${createAnalysisView.toString()})</script></body></html>`
}
module.exports={html}
