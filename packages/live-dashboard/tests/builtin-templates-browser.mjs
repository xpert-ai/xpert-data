// Production iframe + real library services; platform capabilities use the isolated fixture.
// Requires LIVE_DASHBOARD_LIBRARY_TEST_DATABASE_URL and Playwright Chromium.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
const require = createRequire(import.meta.url)
require('reflect-metadata')
const { chromium } = require('playwright-core')
const { DataSource } = require('typeorm')
const { entities } = require('./library-v2-fixture.cjs')
const { executionFixture } = require('./library-execution-fixture.cjs')
const { LibraryBuiltinTemplatesService } = require('../dist/lib/library/builtin-templates.service')
const { LibraryDirectoryService } = require('../dist/lib/library/directory.service')
const { dashboardRemoteEntry } = require('../dist/lib/remote-entry')
const url = process.env.LIVE_DASHBOARD_LIBRARY_TEST_DATABASE_URL
assert.ok(url, 'Use a disposable PostgreSQL database for this test')
const schema = `template_browser_${randomUUID().replaceAll('-', '')}`
const db = new DataSource({ type: 'postgres', url, schema, entities: entities.LIBRARY_V2_ENTITIES,
  synchronize: false, extra: { options: `-c search_path=${schema},public` } })
await db.initialize(); await db.query(`CREATE SCHEMA "${schema}"`); await db.synchronize()
const f = await executionFixture(db), builtin = new LibraryBuiltinTemplatesService(f.catalog, f.transfers, f.tasks)
const directory = new LibraryDirectoryService(f.catalog), remote = await dashboardRemoteEntry(false, 'templates')
const calls = [], errors = [], commands = []
let readonly = false, failInsert = true, browser, page
const screenshots = process.env.TEMPLATE_SCREENSHOTS
if (screenshots) await mkdir(screenshots, { recursive: true })
const host = `<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden}iframe{border:0;width:100%;height:100%}</style><iframe id="view" sandbox="allow-scripts allow-downloads allow-forms" src="/view"></iframe><script>
let query={};const frame=document.getElementById('view');
function send(message){frame.contentWindow.postMessage({channel:'xpertai.remote_component',protocolVersion:1,instanceId:'templates',scopeRevision:1,...message},'*')}
window.addEventListener('message',async event=>{const m=event.data;if(event.source!==frame.contentWindow||m.channel!=='xpertai.remote_component')return;
 if(m.type==='ready'){send({type:'init',surface:'workbench',locale:'zh-Hans',initialQuery:query,theme:{mode:'light'}});return}
 if(!m.requestId)return;
 const response=await fetch('/rpc',{method:'POST',body:JSON.stringify(m)}),result=await response.json();
 send(response.ok?{type:'data',requestId:m.requestId,data:result}:{type:'error',requestId:m.requestId,message:result.message});
 if(m.commandKey==='workbench.navigation.open'&&result.success){query={parameters:m.payload.parameters};send({type:'init',surface:'workbench',locale:'zh-Hans',initialQuery:query,theme:{mode:'light'}})}
});</script></html>`
const server = createServer(async (request, response) => {
  if (request.url !== '/rpc') { response.setHeader('Content-Type', 'text/html; charset=utf-8'); response.end(request.url === '/view' ? remote.html : host); return }
  try {
    const chunks = []; for await (const chunk of request) chunks.push(chunk)
    const message = JSON.parse(Buffer.concat(chunks).toString()); calls.push(message)
    const context = { ...f.context, readonly }
    let result
    if (message.type === 'requestData') result = { meta: { canEdit: !readonly, datasets: [], sources: [], page: 1, hasMore: false } }
    else if (message.type === 'invokeClientCommand') {
      commands.push(message)
      result = message.commandKey === 'assistant.composer.insert' && failInsert ? { success: false, code: 'COMPOSER_UNAVAILABLE' } : { success: true }
      if (message.commandKey === 'assistant.composer.insert') failInsert = false
    } else {
      let data
      switch (message.actionKey) {
        case 'resource-directory': data = await directory.list(context, message.input); break
        case 'resource-prepare-builtin-template': data = await builtin.prepare(context, message.input); break
        case 'resource-thumbnail': data = await directory.thumbnail(context, message.input.releaseId, message.input.assetId); break
        default: throw Error(`Unexpected action ${message.actionKey}`)
      }
      result = { success: true, data }
    }
    response.setHeader('Content-Type', 'application/json'); response.end(JSON.stringify(result))
  } catch (error) { response.statusCode = 400; response.end(JSON.stringify({ message: error.message })) }
})
server.listen(0, '127.0.0.1'); await once(server, 'listening')
try {
  browser = await chromium.launch({ headless: true })
  page = await browser.newPage({ viewport: { width: 1440, height: 1024 } }); page.setDefaultTimeout(10000)
  page.on('pageerror', error => errors.push(error.message))
  const address = `http://127.0.0.1:${server.address().port}`
  await page.goto(address)
  const view = page.frameLocator('#view'), cards = view.locator('[data-catalog-entry]')
  const waitCount = count => page.frames().find(frame => frame.url().endsWith('/view')).waitForFunction(count => document.querySelectorAll('[data-catalog-entry]').length === count, count)
  await cards.last().waitFor(); assert.equal(await cards.count(), 6)
  assert.equal(await view.getByRole('button', { name: /^使用模板 ·/ }).count(), 6)
  assert.equal(calls.filter(c => c.actionKey === 'resource-prepare-builtin-template').length, 0)
  if (screenshots) await page.screenshot({ animations: 'disabled', path: `${screenshots}/templates-desktop.png` })
  // Browse and search do not import anything or insert a conversation.
  await view.getByRole('button', { name: '增长分析', exact: true }).click()
  await waitCount(3)
  await view.getByRole('button', { name: '全部', exact: true }).click(); await waitCount(6)
  const search = view.getByRole('textbox', { name: '搜索标题或说明' })
  await search.fill('风险'); await search.press('Enter')
  await waitCount(1); await view.locator('[data-catalog-entry="analysis-template-risk-monitoring"]').waitFor()
  assert.equal(await cards.count(), 1)
  await search.fill(''); await search.press('Enter'); await waitCount(6)
  await view.locator('[data-catalog-entry="analysis-template-growth-attribution"]').waitFor()
  const card = view.locator('[data-catalog-entry="analysis-template-growth-attribution"]'), footer = card.locator('.template-card-footer')
  const opacity = value => footer.evaluate((el, value) => getComputedStyle(el).opacity === value, value)
  await page.mouse.move(0, 0)
  assert.equal(await opacity('0'), true)
  await card.hover(); await page.waitForTimeout(200)
  assert.equal(await opacity('1'), true)
  if (screenshots) await page.screenshot({animations:'disabled',path:`${screenshots}/template-hover.png`})
  await page.mouse.move(0, 0); await page.waitForTimeout(200)
  assert.equal(await opacity('0'), true)
  await card.getByRole('button').focus(); await page.waitForTimeout(200)
  assert.equal(await opacity('1'), true, 'keyboard focus reveals the controls')
  await page.keyboard.press('Enter')
  await view.getByRole('alert').filter({ hasText: 'COMPOSER_UNAVAILABLE' }).waitFor()
  assert.equal(await view.getByRole('dialog').count(), 0)
  await card.hover()
  await card.getByRole('button', {name:'使用模板 · 增长归因分析',exact:true}).click()
  await card.getByRole('button', {name:'已填入对话 · 增长归因分析',exact:true}).waitFor()
  assert.equal(await card.getByRole('button').isDisabled(), true)
  assert.equal(await view.getByRole('dialog').count(), 0)
  const preparations = calls.filter(c => c.actionKey === 'resource-prepare-builtin-template')
  assert.equal(preparations.length, 2); assert.equal(preparations[0].input.requestId, preparations[1].input.requestId)
  assert.equal(f.jobs.size, 0, 'preparing only fills the composer')
  const draft = commands.filter(c => c.commandKey === 'assistant.composer.insert').at(-1).payload
  const recipe = JSON.parse(f.runtime.state.files.get(draft.workspaceFiles[0].path).toString())
  const result = await f.execution.instantiate(f.context, recipe.action.arguments, ['file.table']); await f.run(result)
  assert.equal((await f.execution.status(f.context, result.executionId)).state, 'succeeded')
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 844 })
    assert.ok(await view.locator('html').evaluate(el => el.scrollWidth <= el.clientWidth + 1))
    if (screenshots) await page.screenshot({ animations: 'disabled', path: `${screenshots}/template-${width}.png` })
  }
  const touchContext = await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  const touchPage = await touchContext.newPage(); await touchPage.goto(address)
  const touchView = touchPage.frameLocator('#view'), touchCard = touchView.locator('.template-card').first()
  await touchCard.waitFor()
  assert.equal(await touchCard.locator('.template-card-footer').evaluate(el=>getComputedStyle(el).opacity), '1')
  assert.ok(await touchView.locator('html').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await touchCard.getByRole('button').tap()
  await touchCard.getByRole('button',{name:/^已填入对话/}).waitFor()
  assert.equal(await touchView.getByRole('dialog').count(),0)
  if(screenshots)await touchPage.screenshot({animations:'disabled',path:`${screenshots}/templates-touch.png`})
  await touchContext.close()
  await page.setViewportSize({width:1100,height:900})
  await page.evaluate(() => send({type:'init',surface:'workbench',locale:'en',initialQuery:{},theme:{mode:'dark',density:'compact',tokens:{
    '--xui-color-background':'#09090b','--xui-color-foreground':'#fafafa','--xui-color-card':'#18181b',
    '--xui-color-popover':'#18181b','--xui-color-popover-foreground':'#fafafa','--xui-color-card-foreground':'#fafafa',
    '--xui-color-secondary':'#27272a','--xui-color-secondary-foreground':'#fafafa','--xui-color-muted':'#27272a',
    '--xui-color-accent':'#27272a','--xui-color-accent-foreground':'#fafafa','--xui-color-muted-foreground':'#a1a1aa',
    '--xui-color-border':'#3f3f46','--xui-color-input':'#3f3f46'
  }}}))
  await view.getByRole('button',{name:/^Use template/}).first().waitFor()
  assert.equal(await view.locator('html').evaluate(el=>el.classList.contains('dark')),true)
  assert.equal(await view.locator('.dashboard-shell').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(9, 9, 11)')
  if (screenshots) await page.screenshot({ animations:'disabled',path:`${screenshots}/templates-dark.png` })
  readonly = true; await page.reload(); await cards.last().waitFor()
  assert.equal(await view.getByRole('button', { name: '使用模板 · 增长归因分析', exact: true }).isEnabled(), false)
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ passed: ['six usable templates', 'category and search', 'hover and keyboard reveal', 'no details dialog', 'direct composer insert and retry', 'no automatic send', 'saved demo draft', '390/768/1440 layouts', 'touch use', 'dark compact theme', 'read-only'], screenshots }))
} catch (error) {
  if (page && screenshots) await page.screenshot({ animations: 'disabled', path: `${screenshots}/failure.png` })
  throw error
} finally {
  await browser?.close(); await new Promise(resolve => server.close(resolve))
  await db.query(`DROP SCHEMA "${schema}" CASCADE`); await db.destroy()
}
