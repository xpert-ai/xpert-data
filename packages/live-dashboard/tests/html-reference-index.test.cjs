const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join, resolve, sep } = require('node:path')
const { DashboardMiddleware } = require('../dist/lib/middleware.js')
const { preparationReceipt } = require('../dist/lib/query-preparation.js')
const { HTML_DASHBOARD_GUIDANCE, HTML_SUBSCRIPTION_CONTRACT } = require('../dist/lib/html-guidance.js')
const root = join(__dirname, '../skills/live-dashboard')
const read = path => readFileSync(join(root, path), 'utf8')
const index = read('references/index.md')

test('the HTML index routes to existing references within the installed skill', () => {
  const links = [...index.matchAll(/\]\(([^)]+\.md)\) \| `([^`]+)`/g)]
  const paths = links.map(([, link, path]) => {
    const target = resolve(root, 'references', link)
    assert.ok(target.startsWith(join(root, 'references') + sep))
    assert.equal(target, resolve(root, path))
    assert.match(read(path), /^# /)
    return path
  })
  for (const file of ['html-runtime', 'html-lifecycle', 'patterns/decimal-aggregation', 'charts/sankey'])
    assert.ok(paths.includes('references/' + file + '.md'), file)
  assert.equal(new Set(paths).size, paths.length)
  assert.match(read('SKILL.md'), /references\/index\.md/)
  assert.match(read('references/html-runtime.md'), /\(index\.md\)/)
  for (const file of ['SKILL.md','references/html-runtime.md','references/html-lifecycle.md','references/patterns/decimal-aggregation.md'])
    assert.doesNotMatch(read(file), /sankey|data-dashboard-metrics/i)
})

test('system, HTML commands, libraries and query receipts delegate scenario detail to the skill', async () => {
  const strategy = new DashboardMiddleware({})
  const middleware = strategy.createMiddleware({}, { projectId:'project', xpertId:'assistant', tenantId:'tenant', organizationId:'org', userId:'user' })
  const libraries = JSON.parse(await middleware.tools.find(tool => tool.name === 'dashboard_libraries').invoke({}))
  const receipt = preparationReceipt({ id:'orders', parameters:[], output:{ fields:[
    {id:'Revenue',role:'measure',logicalType:'decimal'}
  ] } }, [], false)
  const pattern = /references\/patterns\/decimal-aggregation\.md/
  assert.match(receipt.htmlAmounts, pattern)
  assert.match(libraries.pageRuntime.grouping, pattern)
  assert.deepEqual(receipt.decimalMeasures, ['Revenue'])
  for (const text of [HTML_DASHBOARD_GUIDANCE, HTML_SUBSCRIPTION_CONTRACT, libraries.pageRuntime.subscription])
    assert.match(text, /references\/index\.md/)
  for (const text of [HTML_DASHBOARD_GUIDANCE, JSON.stringify(libraries), receipt.htmlAmounts])
    assert.doesNotMatch(text, /sankey|data-dashboard-metric|groupRows|Number\(exact\)|new Map\(/i)
})

test('the standalone grouping example keeps strings until display and handles zero denominators', () => {
  const code = read('references/patterns/decimal-aggregation.md').match(/```js\n(function summarize[\s\S]*?)\n```/)[1]
  const summarize = new Function('window', code + '\nreturn summarize')({ DashboardDecimal:require('../dist/lib/decimal.js') })
  const data = [
    {type:'A', Sales:'1.004', Profit:'0.1'}, {type:'A', Sales:'2.001', Profit:'0.2'},
    {type:'B', Sales:'0', Profit:'0'}
  ]
  const [a,b] = summarize(data,'type')
  assert.equal(a.sales,'3.005')
  assert.equal(a.profit,'0.3')
  assert.equal(a.salesLabel,'$3.01')
  assert.equal(a.share,'100%')
  assert.equal(b.margin,'—')
  assert.deepEqual(summarize([], 'type'), [])
})
