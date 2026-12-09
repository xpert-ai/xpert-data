// Production bundles in an opaque iframe with synthetic host capabilities.
// Live installation and upstream database acceptance remain separate checks.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { verifyDist } from '../scripts/dist-manifest.mjs'
await verifyDist(fileURLToPath(new URL('..', import.meta.url)))
const { chromium } = createRequire(`${process.argv[2]}/package.json`)('playwright-core')
const server = spawn(process.execPath, [fileURLToPath(new URL('./workbench-host.cjs', import.meta.url))], {
  env: { ...process.env, PORT: '0', DASHBOARD_FIXTURE_HTML: 'true', DASHBOARD_FIXTURE_DOCUMENT: 'true' }, stdio: ['ignore', 'pipe', 'pipe']
})
let browser, page
try {
  const url = await new Promise((resolve, reject) => {
    let output = ''
    const timer = setTimeout(() => reject(Error('Fixture startup timeout')), 15000)
    server.stdout.on('data', chunk => { output += chunk; const match = output.match(/Acceptance host: (http:\/\/127\.0\.0\.1:\d+)/); if (match) { clearTimeout(timer); resolve(match[1]) } })
    server.once('error', error => { clearTimeout(timer); reject(error) })
    server.stderr.on('data', chunk => process.stderr.write(chunk))
  })
  const rpc = async (actionKey, input) => {
    const response = await fetch(`${url}/rpc`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'executeAction', actionKey, input }) })
    const result = await response.json(); assert.equal(response.ok, true, JSON.stringify(result)); assert.equal(result.success, true); return result.data
  }
  const state = async () => (await fetch(`${url}/state`)).json()
  const example = JSON.parse(await readFile(new URL('../examples/postgres-sales.json', import.meta.url)))
  const draft = await rpc('save', { manifest: example, expectedVersionId: null, expectedRevision: 0 })
  browser = await chromium.launch({ headless: true })
  page = await browser.newPage({ viewport: { width: 1280, height: 900 } }); page.setDefaultTimeout(12000)
  const requests = []; page.on('request', request => { if (request.url().endsWith('/rpc')) requests.push(request.postDataJSON()) });
  const errors = []; page.on('pageerror', error => errors.push(error.message))
  const selection = { selectionId: draft.artifactId, parameters: {} }
  await page.route(`${url}/`, async route => {
    const response = await route.fetch()
    await route.fulfill({ response, body: (await response.text()).replace("density:'default',", '').replace('manifest:{},payload:{}', `manifest:{},initialQuery:${JSON.stringify(selection)}`) })
  })
  await page.goto(url)
  const view = page.frameLocator('#view')
  const renderer = view.frameLocator(`iframe[title="${example.title}"]`)
  await renderer.getByRole('cell', { name: 'east', exact: true }).waitFor()
  await renderer.getByRole('cell', { name: 'west', exact: true }).waitFor()
  assert.equal(await view.locator(`iframe[title="${example.title}"]`).getAttribute('sandbox'), 'allow-scripts allow-downloads')
  const out = process.env.DENSITY_EVIDENCE
  if (out) await mkdir(out, { recursive: true })
  const metrics = async () => view.locator('.dashboard-toolbar').evaluate(async toolbar => {
    void toolbar.offsetWidth
    await Promise.allSettled(document.getAnimations().filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity).map(animation => animation.finished))
    const button = toolbar.querySelector('.toolbar-actions button')
    return { root: parseFloat(getComputedStyle(document.documentElement).fontSize), density: document.documentElement.dataset.xuiDensity,
      button: button.getBoundingClientRect().height, icon: button.querySelector('svg').getBoundingClientRect().height,
      padding: parseFloat(getComputedStyle(toolbar).paddingTop), gap: parseFloat(getComputedStyle(toolbar.querySelector('.toolbar-actions')).gap) }
  })
  const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.1, `${actual} should be ${expected}`)
  const initial = await metrics()
  assert.equal(initial.density, 'compact', 'Unspecified density must default to compact')
  assert.equal(initial.root, 14)
  const readCount = () => requests.filter(message => message.type === 'requestData').length
  const reads = readCount()
  const cases = [
    { name: 'compact-fallback', theme: { mode: 'light' }, root: 14 },
    { name: 'standard', theme: { mode: 'light', density: 'default', tokens: {} }, root: 16 },
    { name: 'compact-host', theme: { mode: 'light', density: 'compact', tokens: { densityRootFontSize: '12px' } }, root: 12 },
    { name: 'standard-host', theme: { mode: 'light', density: 'default', tokens: { densityRootFontSize: '12px' } }, root: 12 },
    { name: 'standard-after-compact', theme: { mode: 'light', density: 'default', tokens: { densityRootFontSize: '16px' } }, root: 16 },
    { name: 'compact-dark', theme: { mode: 'dark', tokens: { densityRootFontSize: '14px', colorBackground: '#09090b', colorForeground: '#fafafa', colorPopover: '#18181b', colorPopoverForeground: '#fafafa', colorPrimary: '#fafafa', colorPrimaryForeground: '#18181b', colorSecondary: '#27272a', colorSecondaryForeground: '#fafafa', colorAccentForeground: '#fafafa', colorMuted: '#27272a', colorMutedForeground: '#a1a1aa', colorAccent: '#27272a', colorBorder: '#3f3f46' } }, root: 14 }
  ]
  const results = []
  for (const item of cases) {
    await page.evaluate(({theme,selection}) => send({ type: 'init', locale: 'zh-Hans', initialQuery: selection, theme }), { theme: item.theme, selection })
    await view.locator('html').evaluate(async () => { await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))) })
    const measured = await metrics()
    near(measured.root, item.root); near(measured.button, item.root * 2); near(measured.icon, item.root)
    near(measured.padding, item.root * 0.625); near(measured.gap, item.root * 0.25)
    await view.getByRole('button', { name: '更多操作', exact: true }).click()
    const menu = view.getByRole('menu').first()
    const edit = view.getByRole('menuitem', { name: '编辑工作草稿', exact: true })
    await edit.waitFor(); await metrics()
    const row = await edit.evaluate(element => ({ height: element.getBoundingClientRect().height, font: parseFloat(getComputedStyle(element).fontSize), icon: element.querySelector('svg').getBoundingClientRect().height }))
    near(row.height, item.root * 1.75); near(row.font, item.root * 0.875); near(row.icon, item.root)
    near((await menu.boundingBox()).width, item.root * 15)
    const history = view.getByRole('menuitem', { name: '版本历史', exact: true })
    await history.focus(); await page.keyboard.press('ArrowRight')
    const radio = view.getByRole('menuitemradio', { name: '工作草稿', exact: true })
    await radio.waitFor(); await metrics()
    near((await radio.boundingBox()).height, item.root * 1.75)
    if (out) await page.screenshot({path: `${out}/${item.name}.png`, animations: 'disabled'})
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape')
    assert.equal(readCount(), reads, 'Density and theme changes must not reload the dashboard')
    results.push({name:item.name,...measured,menuRow:row.height})
  }
  for (const width of [600, 375]) {
    await page.setViewportSize({width,height:900})
    await view.getByRole('button', { name: '更多操作', exact: true }).click()
    const menu=view.getByRole('menu').first();await menu.waitFor();await metrics()
    const bounds=await menu.boundingBox();assert.ok(bounds.x>=0&&bounds.x+bounds.width<=width+1)
    assert.ok(await view.locator('.toolbar-actions').evaluate(el=>el.getBoundingClientRect().right<=innerWidth))
    if(out)await page.screenshot({path:`${out}/narrow-${width}.png`,animations:'disabled'})
    await page.keyboard.press('Escape')
  }
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({passed:true,results,checks:['compact default','explicit standard','host density token','theme switching without data reload','button and icon scale','toolbar spacing','portal menu and keyboard submenu scale','narrow menu fit'],errors}))
} finally {
  await browser?.close()
  if (server.exitCode === null) { server.kill(); await once(server, 'exit') }
}
