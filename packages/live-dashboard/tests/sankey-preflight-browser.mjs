// node tests/sankey-preflight-browser.mjs /path/to/xpert-pro
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { validateDocument } from '../sandbox-actions/validate.mjs'

const require = createRequire(`${process.argv[2]}/packages/sandbox-runtime/images/browser/runtime/runner-host.mjs`)
const { chromium } = require('playwright-core')
const host = fileURLToPath(new URL('../dist/sandbox-actions/bundle/host.js', import.meta.url))
const libraries = JSON.parse(await readFile(new URL('../dist/libraries/catalog.json', import.meta.url)))
const reference = await readFile(new URL('../skills/live-dashboard/references/charts/sankey.md', import.meta.url), 'utf8')
const html = reference.match(/```html\n([\s\S]+?)\n```/)[1].replace('REPLACE_BINDING_ID', 'orders')
const data = {
  fields: ['Sales','Profit','Quantity'].map(id => ({ id, logicalType: id === 'Quantity' ? 'int64' : 'decimal', role: 'measure' })),
  rows: [
    { Region:'North', Category:'A', Segment:'Retail', Sales:'1.004', Profit:'-1', Quantity:'9' },
    { Region:'North', Category:'A', Segment:'Office', Sales:'2.001', Profit:'0', Quantity:'3' },
    { Region:'South', Category:'B', Segment:'Office', Sales:'24', Profit:'5', Quantity:'2' }
  ],
  completeness: { scope:'full_query_result', truncated:false }
}
const input = {
  context: { bindingIds:['orders'], defaults:{ Region:null }, theme:'light', locale:'en' },
  dependencies: libraries.filter(l => ['echarts','decimal'].includes(l.id)),
  parameters: { orders:[{ controlId:'Region', type:'string', required:false, defaultValue:null }] },
  datasets: { orders:data }, newDocument:true
}
const legacy = html.replace(/<button .*?<\/button>/g,'').replace(' data-dashboard-metrics="Sales,Quantity"','')
// All four Region → Category and Category → Segment edges total 3
// for both measures, although every individual row distinguishes them.
const balancedRows = [
  ['North','Retail','1','2'], ['North','Office','2','1'],
  ['South','Retail','2','1'], ['South','Office','1','2']
].map(([Region,Segment,Sales,Quantity]) => ({ Region, Category:'A', Segment, Sales, Quantity, Profit:'0' }))
const withRows = rows => ({ datasets:{ orders:{ ...data, rows } } })
const cosmetic = html.replaceAll('D.sum(rows,metric)', "D.sum(rows,'Sales')")
const cases = [
  ['switch both ways and retain through refresh', html],
  ['identical columns', html, null, { datasets:{ orders:{ ...data, rows:data.rows.map(r => ({ ...r, Sales:r.Quantity })) } } }],
  ['equal edge totals from distinct rows', html, null, withRows(balancedRows)],
  ['equal edge totals with cosmetic switch', cosmetic, 'DOCUMENT_SANKEY_SWITCH', withRows(balancedRows)],
  ['one distinguishing row with cosmetic switch', cosmetic, 'DOCUMENT_SANKEY_SWITCH', withRows(balancedRows.slice(0,1))],
  ['equivalent numeric strings', html, null, withRows(data.rows.map(r => ({ ...r, Sales:r.Quantity + '.00' })))],
  ['equal edge totals still require refresh selection', html.replace('latest = rows;', "latest = rows; metric = 'Sales';"), 'DOCUMENT_SANKEY_REFRESH', withRows(balancedRows)],
  ['equal edge totals still require switching back', html.replace('metric = b.dataset.dashboardMetric;', "metric = 'Quantity';"), 'DOCUMENT_SANKEY_RESTORE', withRows(balancedRows)],
  ['missing entire switch', legacy, 'DOCUMENT_SANKEY_METRICS'],
  ['legacy update', legacy, null, { newDocument:false }],
  ['explicit fixed metric', legacy.replace('id="flow"', 'id="flow" data-dashboard-metrics="Sales"')],
  ['missing quantity button', html.replace(/<button .*?销量<\/button>/,''), 'DOCUMENT_SANKEY_CONTROLS'],
  ['terminal tooltip omitted', html.replace('caption:String(value),exact', "caption:String(value),exact:field==='Segment'?null:exact"), 'DOCUMENT_SANKEY_NODE_TOTAL'],
  ['cosmetic switch', cosmetic, 'DOCUMENT_SANKEY_SWITCH'],
  ['loses metric on refresh', html.replace('latest = rows;', "latest = rows; metric = 'Sales';"), 'DOCUMENT_SANKEY_REFRESH'],
  ['broken return to sales', html.replace('metric = b.dataset.dashboardMetric;', "metric = 'Quantity';"), 'DOCUMENT_SANKEY_RESTORE'],
  ['wrong amount type', html.replace('D.format(D.sum(rows,\'Quantity\'),0)', 'D.format(1,0)'), 'DASHBOARD_DECIMAL_EXPECTED_STRING'],
  ['float sum', html.replace("D.sum(rows,'Sales')", "rows.reduce((acc,r)=>acc+Number(r.Sales),0)"), 'DOCUMENT_DECIMAL_PRECISION'],
  ['desktop minimum', html.replace('main{display:grid;', 'main{min-width:950px;display:grid;'), 'DOCUMENT_CHART_RESIZE']
]
const browser = await chromium.launch({ headless:true })
try {
  for (const [name, candidate, failure, options] of cases) {
    const result = await validateDocument({ ...input, ...options, html:candidate }, browser, host)
    assert.equal(result.ok, !failure, name + JSON.stringify(result.errors))
    if (failure) assert(result.errors.some(e => e.includes(failure)), name + JSON.stringify(result.errors))
    console.log('PASS', name)
  }
} finally { await browser.close() }
