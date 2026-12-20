const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { createRequire } = require('node:module')
const { JSDOM } = createRequire(require.resolve('jest-environment-jsdom'))('jsdom')
const { DashboardMiddleware } = require('../dist/lib/middleware.js')
const { HTML_SUBSCRIPTION_CONTRACT } = require('../dist/lib/html-guidance.js')

test('HTML authoring disambiguates the page SDK even when the Assistant also describes Data Xpert', async () => {
  const strategy = new DashboardMiddleware({})
  const middleware = strategy.createMiddleware({}, { projectId: 'project', xpertId: 'assistant', tenantId: 'tenant', organizationId: 'org', userId: 'user' })
  const legacy = 'For window.dataxLiveArtifact check update.ok and read update.result.effect.'
  await middleware.wrapModelCall({ systemMessage: { content: legacy } }, async request => {
    const { content } = request.systemMessage
    const text = typeof content === 'string' ? content : content.map(block => block.text).join('\n')
    assert.ok(text.includes(legacy))
    assert.ok(text.indexOf(HTML_SUBSCRIPTION_CONTRACT) > text.indexOf(legacy))
  })
  for (const command of strategy.meta.slashCommands) {
    assert.equal(command.action.template.includes(HTML_SUBSCRIPTION_CONTRACT), command.workflow.tags.includes('html'))
  }
  const libraries = middleware.tools.find(tool => tool.name === 'dashboard_libraries')
  const { pageRuntime } = JSON.parse(await libraries.invoke({}))
  assert.equal(pageRuntime.subscription, HTML_SUBSCRIPTION_CONTRACT)
  assert.match(pageRuntime.subscription, /window\.xpertLiveArtifact/)
  assert.match(pageRuntime.subscription, /dataset\.rows/)
  assert.match(pageRuntime.batch, /queryMany/)
  assert.match(pageRuntime.filters, /filter parameter is not an output field/)
  assert.match(pageRuntime.subscription, /packaged echarts/)
  assert.match(pageRuntime.filters, /bindSelect alone owns/)
  assert.match(pageRuntime.subscription, /DashboardDecimal/)
  assert.match(pageRuntime.resize, /ResizeObserver/)
  assert.match(pageRuntime.resize, /min-width:0/)
  assert.ok(pageRuntime.subscription.includes(pageRuntime.resize))
  // Execute the exact startup snippet supplied to the model with a bare Dataset.
  const start = new Function('window', 'bindingId', 'renderRows', 'return (async () => {' + pageRuntime.startup + '})()')
  const rows = [{ count: '0' }], completeness = { truncated: false }, defaults = { region: null }
  const received = []
  let listener
  await start({ xpertLiveArtifact: {
    subscribe(id, fn) { assert.equal(id, 'orders'); listener = fn },
    async ready() { return { defaults } },
    async query(id, controls) {
      assert.equal(id, 'orders')
      assert.deepEqual(controls, defaults)
      listener({ rows, completeness })
    }
  } }, 'orders', (...data) => received.push(data))
  listener({ rows: [], completeness })
  assert.deepEqual(received, [[rows, completeness], [[], completeness]])
})

test('the shipped lifecycle renders KPI, chart and table on a Dataset, filter, refresh and reset', async t => {
  const reference = readFileSync(join(__dirname, '../skills/live-dashboard/references/html-lifecycle.md'), 'utf8')
  const html = reference.split('```html')[1].split('```')[0]
  const { window } = new JSDOM(html, { runScripts: 'outside-only' })
  t.after(() => window.close())
  const { document } = window
  const source = [{ region: 'East', month: '2024-01', units: '0', amount: '1.004' }, { region: 'West', month: '2024-01', units: '7', amount: '2.001' }]
  const completeness = { truncated: false, scope: 'full_query_result' }
  let listener, series, selected
  window.echarts = { init: () => ({
    clear() { series = [] },
    setOption(option) { series = Array.from(option.series[0].data) }
  }) }
  window.DashboardDecimal = require('../dist/lib/decimal.js')
  window.xpertLiveArtifact = {
    bindSelect(select, { bindingId, fieldId, allLabel }) {
      assert.equal(select.options.length, 0)
      select.add(new window.Option(allLabel, 'null'))
      for (const row of source) select.add(new window.Option(row[fieldId], JSON.stringify(row[fieldId])))
      select.onchange = () => this.query(bindingId, { region: JSON.parse(select.value) })
    },
    subscribe(id, fn) { listener = fn },
    async ready() { return { defaults: { region: null } } },
    async query(id, { region }) {
      selected = region
      listener({ rows: source.filter(row => region === null || row.region === region), completeness })
    }
  }
  await window.eval(document.querySelector('script').textContent)
  const select = document.querySelector('select')
  function choose(region) {
    select.value = JSON.stringify(region)
    select.dispatchEvent(new window.Event('change'))
    assert.equal(selected, region)
  }
  function check(kpi, bars, count, units = '') {
    assert.equal(select.options.length, 3)
    assert.equal(document.querySelector('#units').textContent, units)
    assert.equal(document.querySelector('output').textContent, kpi)
    assert.deepEqual(series, bars)
    assert.equal(document.querySelectorAll('tbody tr').length, count)
  }
  check('$3.01', [3.005], 1, '7')
  choose('East')
  check('$1.00', [1.004], 1, '0')
  listener({ rows: [{ ...source[0], units: '12', amount: '-1.005' }], completeness })
  check('-$1.01', [-1.005], 1, '12')
  assert.equal(select.value, JSON.stringify('East'))
  listener({ rows: [], completeness })
  check('', [], 0)
  assert.equal(document.querySelector('[role=status]').textContent, '暂无数据')
  listener({ rows: source, completeness: { ...completeness, truncated: true } })
  check('', [], 0)
  assert.equal(document.querySelector('[role=status]').textContent, '数据不完整')
  choose(null)
  check('$3.01', [3.005], 1, '7')
})

test('reject the obsolete success guard only on a Dataset listener', () => {
  const { hasLegacyGuard } = require('../dist/validation/subscription-check.js')
  const run = body => hasLegacyGuard('const live = window.xpertLiveArtifact; ' + body)
  assert.equal(run('live.subscribe("sales", u => { if (!u.ok) return; draw(u.result.effect.rows) })'), true)
  assert.equal(run('live.subscribe("sales", function(d) { if (!d?.ok) { return } draw(d.rows) })'), true)
  assert.equal(run('live.subscribe("sales", d => { if (!response.ok) return; draw(d.rows) })'), false)
  assert.equal(run('live.subscribe("sales", d => { if (!d.rows.length) return; draw(d.rows) })'), false)
  assert.equal(run('other.subscribe("sales", u => { if (!u.ok) return; draw(u) })'), false)
  assert.equal(run('function use(live) { live.subscribe("sales", u => { if (!u.ok) return; }) }'), false)
})
