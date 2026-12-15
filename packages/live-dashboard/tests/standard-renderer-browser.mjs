// Exercise the packaged document with the production v1 adapter inside an opaque frame.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
const require = createRequire(import.meta.url)
const { toDataAnalyticsPayload } = require('../dist/lib/renderer.js')
const { rendererHtml } = require('../dist/lib/renderer-document.js')
const template = await readFile(new URL('../dist/remote/renderer.html', import.meta.url), 'utf8')
const script = '</script><script>window.leaked=true</script>'
const charts = ['bar', 'line', 'area', 'pie', 'scatter'].map(type => ({
  id: type, title: type, type, datasetId: 'sales', x: 'month', y: 'amount', color: 'region'
}))
const manifest = { title: 'Orders', charts, tables: [{ id: 'detail', title: 'Details', datasetId: 'sales', fields: ['region', 'amount'] }] }
const fields = [{ id: 'month', label: 'Month' }, { id: 'region', label: 'Region' }, { id: 'amount', label: 'Revenue', logicalType: 'decimal', unit: 'CNY' }]
const rows = Array.from({ length: 15 }, (_, i) => ({
  month: Math.floor(i / 2) + 1, region: i % 2 ? 'West' : 'East', amount: i === 2 ? null : (120 + i * 9).toFixed(2)
}))
rows.at(-1).region = script
const dataset = { datasetId: 'sales', rows, fields, completeness: { truncated: false } }
const payload = toDataAnalyticsPayload(manifest, [dataset])
const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 740 }, acceptDownloads: true })
  page.setDefaultTimeout(6000)
  const errors = [], requests = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', request => { if (/^https?:/.test(request.url())) requests.push(request.url()) })
  await page.setContent('<body style="margin:0"><iframe sandbox="allow-scripts allow-downloads" style="border:0;width:100vw;height:100vh"></iframe>')
  await page.addScriptTag({ path: new URL('../dist/sandbox-actions/thumbnail/bundle/host.js', import.meta.url).pathname })
  const mount = async input => {
    const html = rendererHtml(template, input)
    await page.evaluate(html => {
      document.documentElement.lang = 'zh-Hans'
      document.documentElement.dataset.xuiDensity = 'compact'
      document.querySelector('iframe').srcdoc = DocumentHost.standardDashboardDocument(html, '', 'system')
    }, html)
  }
  await mount(payload)
  const view = page.frameLocator('iframe')
  await view.locator('canvas').nth(4).waitFor()
  assert.deepEqual(await view.locator('[data-layout-block-id]').evaluateAll(nodes => nodes.map(node => node.dataset.layoutBlockId)),
    [...charts.map(c => 'chart:' + c.id), 'table:detail'])
  const first = view.locator('section').first()
  const menu = first.getByRole('button', { name: '图表操作' })
  await menu.click()
  assert.deepEqual(await view.getByRole('menuitem').allTextContents(), ['编辑图表', '查看数据源', '复制为图片'])
  if (process.env.RENDERER_EVIDENCE) {
    await view.getByRole('menu').evaluate(element => Promise.allSettled(element.getAnimations().map(animation => animation.finished)))
    await page.screenshot({ path: process.env.RENDERER_EVIDENCE + '/menu.png' })
  }
  const dialog = view.getByRole('dialog')
  await view.getByText('查看数据源', { exact: true }).click()
  await dialog.getByRole('cell', { name: '120.00', exact: true }).waitFor()
  await dialog.getByText('源数据 · 共 15 行').waitFor()
  await dialog.getByRole('button', { name: '下一页' }).click()
  await dialog.getByText(script, { exact: true }).waitFor()
  assert.equal(await first.evaluate(() => window.leaked), undefined)
  await page.keyboard.press('Escape')
  await menu.click()
  await view.getByText('编辑图表', { exact: true }).click()
  await dialog.getByRole('combobox').click()
  await view.getByRole('option', { name: '折线图' }).click()
  await dialog.getByRole('checkbox').click()
  await dialog.getByText('应用', { exact: true }).click()
  await menu.click()
  await view.getByText('编辑图表', { exact: true }).click()
  await dialog.getByText('折线图', { exact: true }).waitFor()
  await page.evaluate(() => document.querySelector('iframe').contentWindow.postMessage({
    type: 'live-dashboard.appearance', dark: true, locale: 'zh-Hant', compact: false, rules: ':root[data-theme]{--background:#09090b}'
  }, '*'))
  await dialog.getByText('套用', { exact: true }).waitFor()
  assert.equal(await view.locator('html').getAttribute('data-theme'), 'dark')
  await dialog.getByRole('button', { name: '關閉' }).click()
  await page.setViewportSize({ width: 375, height: 680 })
  await first.getByRole('button', { name: '圖表操作' }).click()
  await view.getByText('複製為圖片', { exact: true }).click()
  await dialog.getByText('下載 PNG', { exact: true }).waitFor()
  assert.ok(await dialog.locator('img').evaluate(node => node.naturalWidth > 100))
  await page.keyboard.press('Escape')
  assert.equal(await view.locator('html').evaluate(root => root.scrollWidth <= root.clientWidth), true)
  // Test the common case of a pie using its category for both x and color.
  const pie = { ...charts[3], x: 'region', title: 'Share' }
  const sales = [rows[0], rows[1]]
  await page.setViewportSize({ width: 900, height: 700 })
  await mount(toDataAnalyticsPayload({ ...manifest, charts: [pie], tables: [] }, [{ ...dataset, rows: sales }]))
  await view.getByRole('heading', { name: 'Share' }).waitFor()
  await view.locator('canvas').first().waitFor()
  await mount(toDataAnalyticsPayload({ ...manifest, charts: [pie], tables: [] }, [{ ...dataset, rows: [{ ...rows[0], amount: '-1.00' }] }]))
  await view.getByText('饼图需要非负数值，且合计大于零。').waitFor()
  await mount(toDataAnalyticsPayload(manifest, [{ ...dataset, rows: [] }]))
  await view.getByText('当前筛选条件下暂无数据').nth(5).waitFor()
  assert.equal(await view.locator('canvas').count(), 0)
  assert.deepEqual(requests, [])
  assert.deepEqual(errors, [])
  console.log('PASS standard charts, raw data, pagination, locale, editing, image fallback, empty state and frame isolation')
} finally { await browser.close() }
