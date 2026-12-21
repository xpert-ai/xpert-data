# ECharts Sankey flow with switchable measures

Use this complete HTML example for a Sankey (桑基图) or a weighted flow between stages.
Read [exact grouping](../patterns/decimal-aggregation.md) for decimal arithmetic.
The measures determine widths. Other measures may be used only for KPIs or the table.
This example uses one complete Binding, a nullable Region, additive USD Sales and
Profit, and int64 Quantity. Substitute the actual preview IDs and field types.
Use libraries `["echarts","decimal"]`. Do not embed example rows.

For a new independent flow dashboard, use a fresh path such as
`dashboards/flow-<unique suffix from this run>.html` (substitute a short
alphanumeric suffix from the current previewId). If sandbox_write_file
reports an existing file, write the same new HTML to a different unused path.
Never read or replace the old page. Save the new path with
`creationIntent: "new"` on the first dashboard_create_html call.

On a new multi-measure source declare
`data-dashboard-metrics="Sales,Quantity"` on the ECharts container, using
actual IDs. For a fixed width measure use one ID. With a switch, include one
visible button per ID with `data-dashboard-metric`, `aria-controls` referencing
the chart and exactly one `aria-pressed="true"`. Rebuild links per adjacent
pair from the latest Dataset. Keep a single selected metric across filters and
refresh. Aggregate every node separately from rows, including the final layer,
so outgoing links are never the only source of tooltip amounts. For requested
click highlighting, toggle a pinned node and redraw with per-link opacity.
Hover emphasis and dispatchAction on a node alone do not pin the links. Group detail
rows by the requested reporting grain, independently from the flow links.

### Labels, currency and gradients

- Keep unique internal IDs for joins and click selection. Store each node's
  human caption separately. Give each link a caption made from the two raw
  display labels. For **both** node and edge tooltips use `p.data.caption`
  and `p.data.exact`. Do not display `p.name`, `source`, `target` or serialized
  tuples. Use rich text or escape labels when building HTML.
- Use `D.usd(exact)` directly for every USD value (KPI, detail, insight,
  tooltip). A loss is `-$2,802.21`. Keep the sign before the dollar symbol.
  Never prefix a formatted number with a dollar sign.
- For requested gradient bands (渐变流带), keep
  `data-dashboard-flow="gradient"` on the chart. Use distinct solid node
  colors per layer. Set `series.lineStyle.color` to `'gradient'` and only set
  `itemStyle.color` in levels. Level or link colors such as `'source'` or
  `'target'` override the series gradient. Vary **opacity alone** for highlighting.
  If a solid flow is requested, omit the gradient declaration and use the
  requested style. Preserve the chosen style across metric changes and refresh.

Check that both directions of the switch change actual widths and tooltip units.
Use one group per node in each layer, plus one group per adjacent pair. Never
sum plotted numbers. Keep filters and the selected measure across refresh.
Adapt the palette and layout. Preserve the supplied grain and currency.
If the user requests an insight, compute it from the requested groups on every
Dataset update and handle empty results. Never hardcode captions or conclusions.

```html
<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<style>
*{box-sizing:border-box} body{margin:0;padding:16px;font:14px system-ui}
main{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
main>*{min-width:0} header{display:flex;gap:8px;flex-wrap:wrap}
button[aria-pressed=true]{background:#13665d;color:white}
#flow{width:100%;height:360px}.table-wrap{overflow-x:auto} td,th{padding:6px}
</style></head><body>
<main>
<header><select aria-label="区域" data-dashboard-control="Region"></select>
<button aria-controls="flow" data-dashboard-metric="Sales" aria-pressed="true">销售额</button>
<button aria-controls="flow" data-dashboard-metric="Quantity" aria-pressed="false">销量</button></header>
<output></output>
<div id="flow" data-dashboard-flow="gradient" data-dashboard-metrics="Sales,Quantity"></div>
<div class="table-wrap"><table><thead><tr><th>品类</th><th>占比</th><th>销售额</th>
<th>利润</th><th>利润率</th><th>销量</th></tr></thead><tbody></tbody></table></div>
</main>
<script>
(async () => {
  const live = window.xpertLiveArtifact, D = window.DashboardDecimal;
  const bindingId = 'REPLACE_BINDING_ID';
  const chart = echarts.init(document.getElementById('flow'), null, {renderer:'svg'});
  const buttons = document.querySelectorAll('button[data-dashboard-metric]');
  const output = document.querySelector('output'), body = document.querySelector('tbody');
  const percent = new Intl.NumberFormat('en-US',{style:'percent',maximumFractionDigits:2});
  const pct = (n,d) => n == null || !Number(d) ? '—' : percent.format(Number(n)/Number(d));
  let metric = 'Sales', latest = [], pinned = null;
  function groups(rows, key) {
    const map = new Map();
    for (const row of rows) {
      const k = key(row);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(row);
    }
    return map;
  }
  function draw() {
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.dashboardMetric === metric));
    const fields = ['Region','Category','Segment'];
    const nodes = [], links = [];
    const id = (field,value) => JSON.stringify([field,value]);
    const label = v => metric === 'Sales' ? D.usd(v) : D.format(v,0);
    // Sum all layers independently, including terminal nodes with no outgoing links.
    for (const field of fields) {
      for (const [value,rows] of groups(latest,r=>r[field])) {
        const exact = D.sum(rows,metric);
        if (exact !== null && Number(exact)>0)
          nodes.push({name:id(field,value),caption:String(value),exact});
      }
    }
    for (const [a,b] of [['Region','Category'],['Category','Segment']]) {
      for (const rows of groups(latest,r=>JSON.stringify([r[a],r[b]])).values()) {
        const exact = D.sum(rows,metric);
        if (exact === null || Number(exact)<=0) continue;
        const source = id(a,rows[0][a]), target = id(b,rows[0][b]);
        const opacity = !pinned ? 0.52 : source === pinned || target === pinned ? 0.92 : 0.08;
        const caption = String(rows[0][a]) + ' → ' + String(rows[0][b]);
        links.push({source,target,caption,value:Number(exact),exact,lineStyle:{opacity}});
      }
    }
    if (!links.length) return chart.clear();
    chart.setOption({
      tooltip:{trigger:'item',renderMode:'richText',
        formatter:p=>p.data.caption + '\n' + (metric === 'Sales' ? '销售额 ' : '销量 ') + label(p.data.exact)},
      series:[{type:'sankey',name:metric,data:nodes,links,
        levels:['#28d7bf','#9b82ff','#ffc065'].map((color,depth)=>({depth,itemStyle:{color}})),
        label:{formatter:p=>p.data.caption},lineStyle:{color:'gradient',curveness:0.5},
        emphasis:{focus:'adjacency'}}]
    },{notMerge:true});
  }
  for (const b of buttons) b.onclick = () => { metric = b.dataset.dashboardMetric; draw(); };
  chart.on('click', p => {
    if (p.dataType !== 'node') return;
    pinned = pinned === p.data.name ? null : p.data.name;
    draw();
  });
  function clear(text) {
    latest = []; chart.clear(); body.replaceChildren(); output.textContent = text;
  }
  function renderRows(rows, completeness) {
    if (completeness.truncated || completeness.scope !== 'full_query_result') return clear('数据不完整');
    if (!rows.length) return clear('暂无数据');
    pinned = null; latest = rows;
    const sales = D.sum(rows,'Sales'), profit = D.sum(rows,'Profit');
    output.textContent = [D.usd(sales),D.usd(profit),D.format(D.sum(rows,'Quantity'),0),pct(profit,sales)].join(' · ');
    body.replaceChildren();
    for (const [name,group] of groups(rows,r=>r.Category)) {
      const s = D.sum(group,'Sales'), p = D.sum(group,'Profit'), tr = body.insertRow();
      for (const value of [name,pct(s,sales),D.usd(s),D.usd(p),pct(p,s),D.format(D.sum(group,'Quantity'),0)])
        tr.insertCell().textContent = value;
    }
    draw();
  }
  const select = document.querySelector('select');
  live.subscribe(bindingId, dataset => renderRows(dataset.rows, dataset.completeness));
  select.addEventListener('xpert-query-error', () => clear('筛选失败'));
  live.bindSelect(select,{bindingId,controlId:'Region',fieldId:'Region',allLabel:'全部区域'});
  const {defaults} = await live.ready();
  await live.query(bindingId,defaults);
})().catch(() => { document.querySelector('output').textContent = '初始化失败'; });
</script></body></html>
```
