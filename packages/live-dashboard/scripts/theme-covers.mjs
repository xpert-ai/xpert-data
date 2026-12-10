import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const require = createRequire(import.meta.url)
const designs = require('./content/builtin-theme-designs.json')
const entries = require('../src/lib/library/catalog-blueprints.json')
const { templates } = require('../examples/analysis-templates/analysis-template-content.cjs')
const { preview } = require('../examples/analysis-templates/analysis-template-preview.cjs')
const { themeStyles } = require('../dist/lib/library/theme-design.js')
const directory = new URL('../assets/library/catalog/', import.meta.url)
const hash = value => createHash('sha256').update(value).digest('hex')
export function themePreview(entry) {
  const title = entries.find(x => x.key === entry.key).translations['zh-Hans'].title
  return preview(templates[1], { title: `${title} / 转化分析` })
    .replace('<html lang="zh-CN">', `<html lang="zh-CN" data-visual-theme="${entry.design.treatment}">`)
    .replace('</head>', `<style id="xpert-visual-theme">${themeStyles(entry.design)}</style></head>`)
}
export async function readThemeCover(entry) {
  const locks = JSON.parse(await readFile(new URL('theme-covers.json', directory)))
  const bytes = await readFile(new URL(`${entry.key}.png`, directory)), lock = locks[entry.key]
  if (lock?.source !== hash(themePreview(entry)) || lock?.png !== hash(bytes)) throw Error(`Stale theme cover ${entry.key}; run scripts/theme-covers.mjs`)
  return bytes
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { chromium } = await import('playwright-core'), browser = await chromium.launch({ headless: true }), locks = {}
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
    for (const entry of designs) {
      const source = themePreview(entry)
      await page.setContent(source); await page.locator('body[data-state="ready"]').waitFor(); await page.evaluate(() => document.fonts.ready)
      const bytes = await page.screenshot({ type: 'png' })
      await writeFile(new URL(`${entry.key}.png`, directory), bytes)
      locks[entry.key] = { source: hash(source), png: hash(bytes) }
    }
    await writeFile(new URL('theme-covers.json', directory), JSON.stringify(locks, null, 2) + '\n')
    console.log(`Rendered ${designs.length} themes from the actual analysis HTML`)
  } finally { await browser.close() }
}
