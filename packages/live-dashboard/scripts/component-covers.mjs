import { createRequire } from 'node:module'
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { componentSpec } from './components/specs.mjs'
import { fixture, previewOptions } from './components/fixtures.mjs'
const require = createRequire(import.meta.url),
  entries = require('../src/lib/library/catalog-blueprints.json').filter(
    (x) => x.kind === 'component'
  )
const directory = new URL('../assets/library/catalog/', import.meta.url),
  hash = (v) => createHash('sha256').update(v).digest('hex')
export async function componentSource() {
  const result = await build({
    configFile: false,
    logLevel: 'error',
    build: {
      write: false,
      minify: false,
      lib: {
        entry: fileURLToPath(
          new URL('./components/runtime.mjs', import.meta.url)
        ),
        name: 'XpertComponents',
        formats: ['iife']
      },
      rollupOptions: { output: { exports: 'named' } }
    }
  })
  return (Array.isArray(result) ? result[0] : result).output.find(
    (x) => x.type === 'chunk'
  ).code
}
export async function componentPreview(entry, script) {
  const spec = componentSpec(entry),
    style = await readFile(
      new URL('./components/style.css', import.meta.url),
      'utf8'
    ),
    echarts = await readFile(
      require.resolve('echarts/dist/echarts.min.js'),
      'utf8'
    )
  const config = {
      ...spec.config,
      options: { ...spec.config.options, ...previewOptions(spec.kind) }
    },
    data = fixture(spec.kind)
  const safe = (v) => JSON.stringify(v).replaceAll('<', '\\u003c')
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>body{margin:0;padding:52px;background:#f4f6fa;color:#243247;font-family:system-ui}main{max-width:1056px;margin:auto}.demo{font-size:12px;color:#718096;letter-spacing:.1em;margin-bottom:18px}.xp-component{min-height:460px}.sample-slot{padding:24px;background:#f4f7fb;border-radius:8px;margin:12px 0}.sample-slot strong{font-size:28px;display:block;margin-top:12px}</style><style>${style}</style><script>${echarts}</script></head><body><main><div class="demo">XPERT COMPONENTS · 合成演示数据</div><div id="component"></div></main><script>${script}</script><script>(()=>{const config=${safe(
    config
  )};if(${safe(
    spec.category
  )}==='layout'){config.slots=['经营概览','渠道明细','补充说明'].map((title,i)=>{const element=document.createElement('div');element.className='sample-slot';element.textContent=['本月销售额','线上渠道贡献','指标口径说明'][i];const strong=document.createElement('strong');strong.textContent=['¥1,286,400','+13.6%','统一时间范围'][i];element.append(strong);return {title,element}})}window.events=[];config.onFilter=value=>window.events.push(value);window.component=XpertComponents.mount(document.getElementById('component'),config);window.previewRows=${safe(
    data
  )};if(window.previewRows.length)window.component.update(window.previewRows);document.body.dataset.state='ready';})();</script></body></html>`
}
export async function readComponentCover(entry, script) {
  const locks = JSON.parse(
      await readFile(new URL('component-covers.json', directory))
    ),
    bytes = await readFile(new URL(entry.key + '.png', directory))
  if (
    locks[entry.key]?.source !== hash(await componentPreview(entry, script)) ||
    locks[entry.key]?.png !== hash(bytes)
  )
    throw Error('Stale component cover ' + entry.key)
  return bytes
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const { chromium } = await import('playwright-core'),
    browser = await chromium.launch({ headless: true }),
    locks = {},
    script = await componentSource()
  try {
    const page = await browser.newPage({
      viewport: { width: 1160, height: 720 }
    })
    for (const entry of entries) {
      const source = await componentPreview(entry, script)
      await page.setContent(source)
      await page
        .locator('#component[data-state="ready"]')
        .waitFor({ timeout: 8000 })
        .catch(async (error) => {
          throw Error(
            entry.key +
              ': ' +
              (await page.locator('body').innerText()) +
              ' / ' +
              error.message
          )
        })
      await page.evaluate(() => document.fonts.ready)
      const bytes = await page.screenshot()
      await writeFile(new URL(entry.key + '.png', directory), bytes)
      locks[entry.key] = { source: hash(source), png: hash(bytes) }
    }
    await writeFile(
      new URL('component-covers.json', directory),
      JSON.stringify(locks, null, 2) + '\n'
    )
    console.log(`Rendered ${entries.length} component covers`)
  } finally {
    await browser.close()
  }
}
