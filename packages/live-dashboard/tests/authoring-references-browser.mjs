import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const { decodePackage } = require('../dist/lib/library/archive')
const file = path => fileURLToPath(new URL(path, import.meta.url))
const hotel = decodePackage(readFileSync(file('../dist/builtin-tasks/hotel-operations.zip')))
const template = hotel.resources.find(item => item.kind === 'analysis-template')
const data = hotel.resources.find(item => item.kind === 'public-dataset')
const examples = [
  { name: 'regional-sales', html: readFileSync(file('../skills/live-dashboard/examples/regional-sales/dashboard.html'), 'utf8'),
    rows: require('../skills/live-dashboard/examples/regional-sales/demo.json'), selector: '#status', all: '销售额合计 50,000 元', filtered: '销售额合计 12,000 元',
    defaults: { region: null }, filters: [['#region', 'East']] },
  { name: 'hotel-operations', html: hotel.blobs.get(template.assets.find(item => item.purpose === 'document').sha256).toString(),
    rows: JSON.parse(hotel.blobs.get(data.assets[0].sha256)), selector: '#total', all: '720', filtered: '120',
    defaults: {}, filters: [['#hotel', 'City Hotel'], ['#channel', 'Direct']] }
]

const browser = await chromium.launch()
try {
  for (const example of examples) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
    await page.exposeFunction('queryRows', parameters => {
      const rows = example.rows.filter(row => !parameters.region || row.region === parameters.region)
      return { rows, completeness: { truncated: false, scope: 'full_query_result', returnedRows: rows.length, totalAccuracy: 'exact' },
        freshness: { sourceFetchedAt: new Date().toISOString() } }
    })
    const frame = page.frameLocator('iframe')
    const show = text => frame.locator(example.selector).getByText(text, { exact: true }).waitFor()
    async function open() {
      await page.setContent('<style>body{margin:0}iframe{display:block;width:100vw;height:100vh;border:0}</style><iframe></iframe>')
      await page.addScriptTag({ path: file('../dist/sandbox-actions/bundle/host.js') })
      await page.evaluate(({ html, defaults }) => {
        DocumentHost.installArtifactDocumentFramePolicy(document)
        window.queryReads = 0
        window.host = DocumentHost.mountArtifactDocument(document.querySelector('iframe'), {
          html, context: { bindingIds: ['current-source'], defaults, theme: 'light', locale: 'zh-Hans' },
          query: async request => {
            const data = await window.queryRows(request.controls)
            window.queryReads++
            return data
          }
        })
      }, { html: example.html, defaults: example.defaults })
      await show(example.all)
    }
    await open()
    if (example.name === 'regional-sales' && process.env.REGIONAL_PREVIEW) await page.screenshot({ path: process.env.REGIONAL_PREVIEW })
    for (const [selector, label] of example.filters) await frame.locator(selector).selectOption({ label })
    await show(example.filtered)
    const before = await page.evaluate(() => window.queryReads)
    await page.evaluate(() => window.host.refresh())
    await page.waitForFunction(before => window.queryReads > before, before)
    await show(example.filtered)
    await page.goto('about:blank')
    await open()
    await page.close()
    console.log(example.name + ': SDK document host, filter, refresh and reopen passed')
  }
} finally { await browser.close() }
