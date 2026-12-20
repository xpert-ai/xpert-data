# HTML / ECharts lifecycle example

Use one complete Binding when a KPI, chart and table share filters. Replace the IDs
with exact preview IDs. This example assumes one row per region and month, an
optional region control defaulting to null, additive USD decimal strings in amount
and int64 strings in units. Adapt the grain, measures, currency and layout. Never
copy placeholder IDs or embed preview rows. Save with libraries `["echarts","decimal"]`.

The region select starts empty. Only bindSelect creates All and the unique options,
sets the selection and handles change. Never write options or select.value anywhere
else. Reset by querying defaults. Refresh by Binding ID. For a shared filter across
several Bindings or a fixed enum use the separate custom-select pattern in
[html-runtime.md](html-runtime.md) without bindSelect.

```html
<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  body { margin: 24px; font: 16px system-ui; color: #142940 }
  .panel { display: grid; grid-template-columns: minmax(0, 1fr); min-width: 0 }
  #chart { width: 100%; min-width: 0; height: 300px }
  .details { overflow-x: auto }
  th, td { padding: 6px 16px; text-align: right }
</style>
</head>
<body>
<label>区域 <select id="region" data-dashboard-control="region"></select></label>
<button id="reset">重置</button>
<button id="refresh">刷新</button>
<p role="status">正在加载</p>
<p>销售额 <output id="sales"></output> · 商品件数 <output id="units"></output></p>
<div class="panel"><div id="chart"></div></div>
<div class="details"><table>
  <thead><tr><th>月份</th><th>销售额</th><th>商品件数</th></tr></thead>
  <tbody></tbody>
</table></div>
<script>
(async () => {
  const bindingId = 'REPLACE_BINDING_ID';
  const live = window.xpertLiveArtifact;
  const D = window.DashboardDecimal;
  const select = document.getElementById('region');
  const sales = document.getElementById('sales'), units = document.getElementById('units');
  const body = document.querySelector('tbody'), status = document.querySelector('[role=status]');
  const panel = document.getElementById('chart');
  const chart = window.echarts.init(panel, null, {renderer:'svg'});
  // The Workbench observes panel size and resizes this instance without a query.
  // Keep the same container on filter, refresh, expand and collapse.

  function clear(message) {
    sales.textContent = units.textContent = '';
    body.replaceChildren();
    chart.clear();
    status.textContent = message;
  }
  function renderRows(rows, completeness) {
    if (completeness.truncated || completeness.scope !== 'full_query_result') return clear('数据不完整');
    if (!rows.length) return clear('暂无数据');
    const groups = new Map();
    for (const row of rows) {
      if (!groups.has(row.month)) groups.set(row.month, []);
      groups.get(row.month).push(row);
    }
    sales.textContent = D.usd(D.sum(rows, 'amount'));
    units.textContent = D.format(D.sum(rows, 'units'), 0);
    const months = [...groups.keys()].sort(); // verified YYYY-MM
    const amounts = months.map(month => D.sum(groups.get(month), 'amount'));
    body.replaceChildren();
    months.forEach((month, index) => {
      const tr = body.insertRow();
      const quantity = D.sum(groups.get(month), 'units');
      for (const text of [month, D.usd(amounts[index]), D.format(quantity, 0)])
        tr.insertCell().textContent = text;
    });
    chart.setOption({
      tooltip: { trigger:'item', formatter: item => D.usd(amounts[item.dataIndex]) },
      xAxis: { type:'category', data:months }, yAxis: { type:'value', name:'USD' },
      series: [{ name:'销售额', type:'bar', data:amounts.map(v => v === null ? null : Number(v)) }]
    }, {notMerge:true});
    status.textContent = '更新于 ' + new Date().toLocaleTimeString();
  }

  live.subscribe(bindingId, dataset => renderRows(dataset.rows, dataset.completeness));
  select.addEventListener('xpert-query-error', () => clear('筛选失败'));
  live.bindSelect(select, {bindingId, controlId:'region', fieldId:'region', allLabel:'全部区域'});
  const { defaults } = await live.ready();
  document.getElementById('refresh').onclick = () => live.refresh(bindingId).catch(() => clear('刷新失败'));
  document.getElementById('reset').onclick = () => live.query(bindingId, defaults).catch(() => clear('重置失败'));
  await live.query(bindingId, defaults);
})().catch(error => {
  document.querySelector('[role=status]').textContent = '初始化失败';
  console.error(error);
});
</script>
</body>
</html>
```

- Test at a narrow split pane, expand to full width and collapse again.
  The plot should track the container width and keep the selected filter and data.
  A DOCUMENT_CHART_RESIZE error means the plot is stale or the chart overflows its frame.
  Check the flex/grid parents as well as the chart container.
- Use the Dataset itself in subscribe, including on toolbar refresh. Clear stale results
  when empty or incomplete. Replace chart axes and series together on every delivery.
- Keep raw decimal strings until all rows in each group have been summed. Round each
  displayed amount once. Plot numeric copies only. Use the exact totals for tooltips.
  Never sum ratios, distinct counts or averages across groups.
- Use verified previewIds and controls directly after a ready preparation. For custom
  queries verify the real filter with dashboard_test_filter. On preflight failure
  repair the same source and retry the save.
