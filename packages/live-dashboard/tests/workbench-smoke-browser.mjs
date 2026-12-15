// Production bundles in an opaque iframe with synthetic host capabilities.
// Live installation and upstream database acceptance remain separate checks.
import { exerciseLayout } from './workbench-layout.mjs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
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
  const errors = []; page.on('pageerror', error => errors.push(error.message))
  const selection = { selectionId: draft.artifactId, parameters: {} }
  await page.route(`${url}/`, async route => {
    const response = await route.fetch()
    await route.fulfill({ response, body: (await response.text()).replace('manifest:{},payload:{}', `manifest:{},initialQuery:${JSON.stringify(selection)}`) })
  })
  await page.goto(url)
  const view = page.frameLocator('#view')
  const renderer = view.frameLocator(`iframe[title="${example.title}"]`)
  await renderer.getByRole('cell', { name: 'east', exact: true }).waitFor()
  await renderer.getByRole('cell', { name: 'west', exact: true }).waitFor()
  assert.equal(await view.locator(`iframe[title="${example.title}"]`).getAttribute('sandbox'), 'allow-scripts allow-downloads')
  await exerciseLayout({ page, view, renderer, state })
  const before = await state()
  await view.getByLabel('区域', { exact: true }).click()
  await view.getByRole('option', { name: 'west', exact: true }).click()
  await view.getByRole('button', { name: '应用筛选', exact: true }).click()
  await renderer.getByRole('cell', { name: 'west', exact: true }).waitFor()
  await renderer.getByRole('cell', { name: 'east', exact: true }).waitFor({ state: 'hidden' })
  assert.equal((await state()).parameters.at(-1).region, 'west')
  await view.locator('.canvas-panel[aria-busy="false"]').waitFor()
  const refreshed = page.waitForResponse(response => response.url() === `${url}/rpc` && response.request().postDataJSON()?.actionKey === 'query-binding')
  await view.getByRole('button', { name: '刷新', exact: true }).click()
  assert.equal((await refreshed).status(), 200)
  assert.ok((await state()).queries > before.queries)
  await view.getByRole('button', { name: '发布草稿', exact: true }).click()
  await view.getByRole('button', { name: '取消', exact: true }).click()
  assert.equal((await state()).versions, 0)
  await view.getByRole('button', { name: '发布草稿', exact: true }).click()
  await view.getByRole('button', { name: '确认发布', exact: true }).click()
  await view.getByRole('status').filter({ hasText: '正式版 v1' }).waitFor()
  assert.equal((await state()).versions, 1)
  await renderer.locator('.placed-view').first().waitFor()
  assert.equal(await view.getByRole('button', { name: '编辑布局', exact: true }).count(), 0)
  // The working copy can still be arranged immediately after publishing.
  await view.getByRole('button', { name: '更多操作', exact: true }).click()
  await view.getByRole('menuitem', { name: '版本历史', exact: true }).hover()
  await view.getByRole('menuitemradio', { name: '工作草稿', exact: true }).click()
  await view.getByRole('button', { name: '编辑布局', exact: true }).click()
  await view.getByRole('button', { name: '恢复自动布局', exact: true }).click()
  const beforeReset = await state()
  await view.getByRole('button', { name: '保存布局', exact: true }).click()
  await renderer.locator('main > .panel').first().waitFor()
  assert.equal((await state()).versions, 1)
  assert.equal((await state()).queries, beforeReset.queries, 'Resetting to automatic layout must also reuse data')
  // Content-addressed storage can reuse the original automatic layout bytes.
  await page.reload()
  await view.getByRole('status').filter({ hasText: '草稿 r3' }).waitFor()
  await renderer.locator('main > .panel').first().waitFor()
  assert.equal(await renderer.locator('.placed-view').count(), 0)
  await view.getByRole('button', { name: '更多操作', exact: true }).click()
  await view.getByRole('menuitem', { name: '编辑工作草稿', exact: true }).click()
  await view.getByLabel('看板定义', { exact: true }).fill(JSON.stringify({ ...example, title: 'Migration browser edit' }))
  await view.getByRole('button', { name: '保存', exact: true }).click()
  await view.frameLocator('iframe[title="Migration browser edit"]').getByRole('cell', { name: 'west', exact: true }).waitFor()
  assert.equal((await state()).artifacts.length, 1)
  assert.equal((await state()).versions, 1, 'Editing must not publish implicitly')
  await view.getByRole('button', { name: '发布草稿', exact: true }).click()
  await view.getByRole('button', { name: '确认发布', exact: true }).click()
  await view.getByRole('status').filter({ hasText: '正式版 v2' }).waitFor()
  await page.reload()
  await view.frameLocator('iframe[title="Migration browser edit"]').getByRole('cell', { name: 'east', exact: true }).waitFor()
  assert.equal((await state()).versions, 2)
  for (const width of [1280, 600, 375]) {
    await page.setViewportSize({ width, height: 900 })
    const geometry = await view.locator('body').evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }))
    assert.ok(geometry.scroll <= geometry.width + 1, JSON.stringify(geometry))
    assert.ok(await view.getByRole('button', { name: '更多操作', exact: true }).isVisible())
  }
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ passed: ['opaque iframe rendering', 'drag, resize, keyboard layout, save, reload, responsive, cancel and publish', 'standard table values', 'server filtering', 'fresh query', 'cancel publication', 'explicit publication', 'edit preserves identity and version', 'second immutable version', 'top-level reload', 'three viewport widths'] }))
} catch (error) {
  if (page) for (const frame of page.frames()) console.error(JSON.stringify({ frame: frame.url().slice(0, 100), text: (await frame.locator('body').innerText().catch(() => '')).slice(0, 1800) }))
  throw error
} finally {
  await browser?.close()
  if (server.exitCode === null) { server.kill(); await once(server, 'exit') }
}
