import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { themePreview } from '../scripts/theme-covers.mjs'
const require = createRequire(import.meta.url), { chromium } = require('playwright-core')
const designs = require('../scripts/content/builtin-theme-designs.json')
const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  for (const entry of designs) {
    await page.setContent(themePreview(entry)); await page.locator('body[data-state="ready"]').waitFor()
    const values = await page.locator('.kpi strong').allTextContents()
    assert.deepEqual(values, ['8.5%', '362,000', '30,700', '2.3 天'], entry.key)
    const actual = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim())
    assert.equal(actual, entry.design.colors.background, entry.key + ': host mode must not replace selected theme')
    await page.locator('#filter').selectOption({ index: 1 }); const filtered = await page.locator('.kpi strong').allTextContents()
    assert.notDeepEqual(filtered, values); await page.locator('#refresh').click(); assert.deepEqual(await page.locator('.kpi strong').allTextContents(), filtered)
    await page.setViewportSize({ width: 390, height: 844 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, entry.key + ': narrow overflow')
    assert.equal(await page.locator('#filter').isVisible(), true)
    await page.setViewportSize({ width: 1440, height: 900 })
  }
  console.log('43 themes: actual design colors, metrics, filtering, refresh and narrow layout passed')
} finally { await browser.close() }
