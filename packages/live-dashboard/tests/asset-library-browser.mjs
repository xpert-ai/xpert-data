// Exact production remote entry in an opaque-origin iframe. Synthetic metadata only.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
const require = createRequire(import.meta.url)
const { dashboardRemoteEntry } = require('../dist/lib/remote-entry.js')
const projectId = '11111111-1111-4111-8111-111111111111', artifactId = '22222222-2222-4222-8222-222222222222'
const context = { sharedAvailable: false, currentProject: { id: projectId, name: 'Live Dashboard 项目' }, access: { canEdit: true, canManage: true, canReadDraft: true } }
const files = [...['dashboards', 'data', 'live-dashboard-examples', 'sessions', 'shared'].map(path => ({ path, kind: 'directory', size: 0 })), { path: 'dashboards/季度预算.xlsx', kind: 'file', size: 3500 }].map(item => ({ ...item, name: item.path.split('/').at(-1), updatedAt: '2026-12-08T12:00:00Z' }))
const dashboards = ['极端天气预警态势分析看板', '增长归因分析 · Demo', '增长归因分析 · Demo', '区域销售 · 演示数据'].map((title, index) => ({ artifactId: index ? `33333333-3333-4333-8333-33333333333${index}` : artifactId, title, isDraft: true, draftRevision: 1, canDelete: true, updatedAt: `2026-12-0${index === 3 ? 7 : 8}T12:00:00Z` }))
const calls = [], commands = []
let previewImage = ''
let delayAssetNavigation = false
const previewCalls = new Map()
// Like ChatKit's local openView, reflect collection navigation when received.
// RPC acknowledgements may arrive out of order and must not replay old queries.
const shell = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}iframe{border:0;width:100%;height:100dvh;display:block}</style></head><body><iframe id="view" title="Asset library" src="/view" sandbox="allow-scripts allow-forms"></iframe><script>
const frame=document.querySelector('iframe');let revision=1,query={},theme={mode:'light',tokens:{'color.primary':'#7434ed','color.primaryForeground':'#ffffff'}},locale='zh-Hans';
const send=m=>frame.contentWindow.postMessage({channel:'xpertai.remote_component',protocolVersion:1,instanceId:'assets',scopeRevision:revision,...m},'*');
const init=()=>send({type:'init',initialQuery:query,theme,locale}); window.qa={visible(value){frame.hidden=!value;send({type:'visibility',visible:value})},init(next){query=next.query??query;theme=next.theme??theme;locale=next.locale??locale;init()},reset(){revision++;send({type:'hostEvent',event:{type:'view.context.changed',data:{revision}}})}};
addEventListener('message',async event=>{if(event.source!==frame.contentWindow)return;const m=event.data;if(m.type==='ready'){init();return}if(!['requestData','executeAction','executeFileAction','requestFileAccess','invokeClientCommand'].includes(m.type))return;if(m.commandKey==='workbench.navigation.open'&&m.payload.viewKey==='live-dashboard__live-dashboard'&&!m.payload.projectId){query={parameters:m.payload.parameters??{}};init()}try{const r=await fetch('/rpc',{method:'POST',body:JSON.stringify(m)}),data=await r.json();if(!r.ok)throw Error(data.message);send({type:'actionResult',requestId:m.requestId,data})}catch(e){send({type:'error',requestId:m.requestId,message:e.message})}});
</script></body></html>`
const server = createServer(async (req, res) => {
  try {
    if (req.url === '/') { res.setHeader('content-type', 'text/html'); return res.end(shell) }
    if (req.url === '/view') { res.setHeader('content-type', 'text/html'); return res.end((await dashboardRemoteEntry()).html) }
    const chunks = []; for await (const chunk of req) chunks.push(chunk)
    const message = JSON.parse(Buffer.concat(chunks).toString()); calls.push(message)
    let data
    if (message.type === 'requestFileAccess') {
      data = { fileName: message.fileKey.split('/').at(-1), url: 'https://example.test/scoped-preview', mimeType: 'text/csv' }
    } else if (message.type === 'invokeClientCommand') {
      commands.push(message)
      if (delayAssetNavigation && message.payload?.parameters?.assetSection === 'assets')
        await new Promise(resolve => setTimeout(resolve, 100))
      data = message.commandKey === 'workbench.content.resolve' ? { success: true, navigation: { target: 'workbench.view', viewKey: 'live-dashboard__dashboard', selectionId: message.payload.resourceId, parameters: { contentId: '44444444-4444-4444-8444-444444444444' } } } : { success: true }
    } else {
      const input = message.input ?? {}
      if (message.actionKey === 'asset-context') data = context
      else if (message.actionKey === 'dashboards') data = { items: dashboards.filter(item => item.title.includes(input.search ?? '')), page: 1, hasMore: false, canEdit: true, mode: 'draft' }
      else if (message.actionKey === 'dashboard-thumbnail') { const count=(previewCalls.get(input.artifactId)??0)+1;previewCalls.set(input.artifactId,count);data=input.artifactId===dashboards[3].artifactId?{status:'unavailable'}:input.artifactId===artifactId&&count===1?{status:'pending'}:{status:'ready',image:previewImage,capturedAt:'2026-12-08T12:00:00Z'} }
      else if (message.actionKey === 'asset-files') data = { items: files.filter(item => item.path.split('/').slice(0, -1).join('/') === input.path && item.name.includes(input.search ?? '')), page: 1, hasMore: false }
      else if (message.actionKey === 'projects') data = { items: [context.currentProject], page: 1, hasMore: false }
      else if (message.actionKey === 'asset-folder') { data = { path: [input.path, input.name].filter(Boolean).join('/') }; files.push({ ...data, name: input.name, kind: 'directory', size: 0, updatedAt: '2026-12-08T12:00:00Z' }) }
      else if (message.actionKey === 'available-dashboards') data = { items: [], nextCursor: null, sharedAvailable: context.sharedAvailable, canEdit: true, mode: 'draft' }
      else throw Error('Unexpected action: ' + message.actionKey)
      data = { success: true, data }
    }
    res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(data))
  } catch (error) { res.statusCode = 400; res.end(JSON.stringify({ message: error.message })) }
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const browser = await chromium.launch({ headless: true })
const output = process.env.ASSET_EVIDENCE
if (output) await mkdir(output, { recursive: true })
try {
  const page = await browser.newPage({ viewport: { width: 1487, height: 1005 } })
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(12000)
  await page.setContent('<html><body style="margin:0;background:#10182b;color:white"><h1>Sales preview fixture</h1><div style="width:60%;height:200px;background:#43bdbc"></div></body></html>')
  previewImage='data:image/jpeg;base64,'+(await page.screenshot({type:'jpeg'})).toString('base64')
  await page.goto(`http://127.0.0.1:${server.address().port}`)
  const view = page.frameLocator('#view')
  const settledTextColor = color => view.locator('.asset-item-label strong').first().evaluate((element, expected) => new Promise((resolve, reject) => {
    const deadline = performance.now() + 2000
    function check() {
      if (getComputedStyle(element).color === expected) return resolve()
      if (performance.now() > deadline) return reject(Error('Theme text color did not settle: ' + getComputedStyle(element).color))
      requestAnimationFrame(check)
    }
    check()
  }), color)
  const settle = () => view.locator('html').evaluate(async element => {
    getComputedStyle(element).color
    await Promise.all(element.getAnimations({ subtree: true }).filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity).map(animation => animation.finished.catch(() => {})))
  })
  const capture = async path => { await settle(); await page.screenshot({ path }) }
  await view.getByRole('button', { name: '极端天气预警态势分析看板', exact: true }).waitFor()
  assert.equal(await view.getByRole('combobox').count(), 0)
  assert.equal(await view.getByRole('button', {name:'共享给本群',exact:true}).count(),0,'Ordinary Project conversations must not show group assets')
  const checkActions = async () => {
    await settle()
    const metrics = await view.locator('.asset-actions button').evaluateAll(buttons=>buttons.map(button=>({height:button.getBoundingClientRect().height,top:button.getBoundingClientRect().top,radius:getComputedStyle(button).borderRadius,font:getComputedStyle(button).fontSize,icon:button.querySelector('svg').getBoundingClientRect().width})))
    assert.equal(metrics.length,3)
    for(const m of metrics){assert.equal(m.height,metrics[0].height);assert.equal(m.top,metrics[0].top);assert.equal(m.radius,metrics[0].radius,JSON.stringify(metrics));assert.equal(m.font,metrics[0].font);assert.equal(m.icon,metrics[0].icon)}
    return metrics[0]
  }
  const waitRoot = expected => view.locator('html').evaluate((element,expected)=>new Promise((resolve,reject)=>{const end=performance.now()+2000;const check=()=>{if(parseFloat(getComputedStyle(element).fontSize)===expected)return resolve();if(performance.now()>end)return reject(Error('Density did not settle'));requestAnimationFrame(check)};check()}),expected)
  const compactActions=await checkActions();assert.equal(compactActions.height,28)
  await page.evaluate(()=>window.qa.init({theme:{mode:'light',density:'default'}}))
  await waitRoot(16);assert.equal((await checkActions()).height,32)
  await page.evaluate(()=>window.qa.init({theme:{mode:'light',density:'compact',tokens:{'densityRootFontSize':'12px'}}}))
  await waitRoot(12);assert.equal((await checkActions()).height,24)
  await page.evaluate(()=>window.qa.init({theme:{mode:'light',density:'compact',tokens:{'densityRootFontSize':'14px','color.primary':'#7434ed','color.primaryForeground':'#ffffff'}}}))

  await waitRoot(14)
  const row = await view.locator('.asset-card').first().boundingBox()
  assert.ok(row.height <= 60, 'More menu must not create another row')
  const action = await view.locator('.asset-card-menu').first().boundingBox()
  assert.ok(action.x > row.x + row.width - 60, 'More menu must stay at the trailing edge')
  // A collection must not redirect historical selection queries into another tab.
  await page.evaluate(id => window.qa.init({ query: { selectionId: id, parameters: { mode: 'draft', assetLayout: 'list' } } }), artifactId)
  await view.locator('.asset-list').first().waitFor()
  assert.equal(commands.length, 0, 'Asset library must not navigate automatically')
  await page.evaluate(() => window.qa.init({ query: {} }))
  await view.locator('.asset-list').first().waitFor()
  assert.equal(await view.getByRole('button', { name: '列表视图', exact: true }).getAttribute('aria-pressed'), 'true')
  assert.equal(await view.locator('.asset-cover').count(), 0)
  assert.equal(await view.locator('.asset-card').first().getByText('极端天气预警态势分析看板', { exact: true }).count(), 1)
  await view.getByRole('button', { name: '极端天气预警态势分析看板', exact: true }).hover()
  if (output) {
    await capture(`${output}/list-desktop.png`)
    await view.locator('.asset-card').first().screenshot({ path: `${output}/row-detail.png` })
    await view.getByRole('button', { name: '新建', exact: true }).click()
    await view.getByRole('menu').waitFor()
    await capture(`${output}/list-menu.png`)
    await page.keyboard.press('Escape')
  }
  const group = view.locator('.asset-group').first()
  await group.locator('summary').click()
  assert.equal(await view.getByRole('button', { name: '极端天气预警态势分析看板', exact: true }).isVisible(), false)
  await group.locator('summary').focus()
  await page.keyboard.press('Enter')
  await view.getByRole('button', { name: '极端天气预警态势分析看板', exact: true }).waitFor()
  const documentOpened = page.waitForResponse(response => response.request().postDataJSON()?.commandKey === 'workbench.navigation.open' && response.request().postDataJSON()?.payload?.viewKey === 'live-dashboard__dashboard')
  await view.getByRole('button', { name: '极端天气预警态势分析看板', exact: true }).click()
  await documentOpened
  assert.deepEqual(commands.filter(item => item.commandKey === 'workbench.navigation.open').map(item => item.payload), [{
    target: 'workbench.view', viewKey: 'live-dashboard__dashboard', selectionId: artifactId,
    parameters: { contentId: '44444444-4444-4444-8444-444444444444', mode: 'draft' }
  }])
  const dashboardReads = () => calls.filter(item => item.actionKey === 'dashboards').length
  const before = dashboardReads()
  const listReads = () => calls.filter(item => ['asset-context', 'asset-files', 'dashboards'].includes(item.actionKey)).length
  const readsBeforeSwitch = listReads()
  await group.locator('summary').click()
  await view.locator('.asset-library').evaluate(element => {
    window.qaAssetNode = element.querySelector('.asset-kind-directory')
    window.qaAssetGroup = element.querySelector('.asset-group')
    element.scrollTop = 90
    window.qaAssetScroll = element.scrollTop
  })
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => window.qa.visible(false))
    await page.evaluate(() => window.qa.visible(true))
    await page.waitForTimeout(200)
    assert.equal(listReads(), readsBeforeSwitch, 'Returning to a Workbench tab must not request unchanged lists')
    assert.ok(await view.locator('.asset-library').evaluate(element =>
      element.querySelector('.asset-kind-directory') === window.qaAssetNode &&
      element.querySelector('.asset-group') === window.qaAssetGroup &&
      !window.qaAssetGroup.open && element.scrollTop === window.qaAssetScroll), 'Keep existing rows, collapsed groups and scroll position')
  }
  await group.locator('summary').click()
  assert.equal(previewCalls.size,0,'List layout does not render thumbnails')
  await view.getByRole('button', { name: '图库视图', exact: true }).click()
  await view.locator('.asset-grid').first().waitFor()
  assert.equal(await view.locator('.asset-card').first().getByText('极端天气预警态势分析看板', { exact: true }).count(), 1)
  await view.locator('.asset-thumbnail img').nth(2).waitFor()
  assert.equal(await view.locator('.asset-thumbnail[data-status=unavailable]').count(),1)
  assert.equal(await view.locator('.asset-thumbnail img').evaluateAll(images=>images.every(img=>img.complete&&img.naturalWidth>0)),true)
  assert.ok((await view.locator('.asset-toolbar').boundingBox()).y < 200, 'Header/navigation should remain compact')
  const previewsBefore=[...previewCalls.values()].reduce((a,b)=>a+b,0)
  for(let i=0;i<2;i++){await page.evaluate(()=>window.qa.visible(false));await page.evaluate(()=>window.qa.visible(true));await page.waitForTimeout(200)}
  assert.equal([...previewCalls.values()].reduce((a,b)=>a+b,0),previewsBefore,'Tab visibility does not regenerate previews')
  if (output) await capture(`${output}/grid.png`)
  for(const width of [820,390]){await page.setViewportSize({width,height:900});assert.ok(await view.locator('html').evaluate(el=>el.scrollWidth<=el.clientWidth+1));if(output)await capture(`${output}/grid-${width}.png`)}
  await page.setViewportSize({width:1487,height:1005})

  await view.getByRole('button', { name: '列表视图', exact: true }).click()
  await view.locator('.asset-list').first().waitFor()
  assert.equal(dashboardReads(), before, 'Layout-only navigation must not refetch')
  await view.getByRole('button', { name: 'dashboards 文件夹', exact: true }).click()
  await view.getByRole('button', { name: '季度预算.xlsx', exact: true }).waitFor()
  assert.equal(await view.getByRole('button', { name: '极端天气预警态势分析看板', exact: true }).count(), 0)
  const openedFile = page.waitForResponse(response => response.request().method() === 'POST' && response.request().postDataJSON()?.commandKey === 'workbench.file.open')
  await view.getByRole('button', { name: '季度预算.xlsx', exact: true }).click()
  await openedFile
  assert.ok(commands.some(item => item.commandKey === 'workbench.file.open' && item.payload.name === '季度预算.xlsx'))
  await view.getByRole('button', { name: '返回', exact: true }).click()
  await view.getByRole('button', { name: '极端天气预警态势分析看板', exact: true }).waitFor()
  assert.equal(dashboardReads(), before)
  await view.getByRole('button', { name: '新建', exact: true }).click()
  await view.getByRole('menuitem', { name: '新建文件夹', exact: true }).click()
  await view.getByRole('dialog').getByRole('textbox', { name: '名称' }).fill('验收文件夹')
  await view.getByRole('dialog').getByRole('button', { name: '创建', exact: true }).click()
  await view.getByRole('button', { name: '验收文件夹 文件夹', exact: true }).waitFor()
  assert.ok(files.some(item => item.path === '验收文件夹'))
  await page.evaluate(() => window.qa.init({ theme: { mode: 'dark', tokens: { 'color.background': '#09090b', 'color.foreground': '#fafafa', 'color.muted': '#27272a', 'color.mutedForeground': '#a1a1aa', 'color.secondary': '#27272a', 'color.secondaryForeground': '#fafafa', 'color.primary': '#fafafa', 'color.primaryForeground': '#18181b', 'color.border': '#3f3f46', 'color.input': '#3f3f46', 'color.accent': '#27272a', 'color.accentForeground': '#fafafa' } } }))
  await view.locator('html.dark').waitFor()
  assert.equal(await view.locator('html.dark').count(), 1)
  assert.equal(await view.locator('.asset-library').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(9, 9, 11)')
  await settledTextColor('rgb(250, 250, 250)')
  if (output) await capture(`${output}/dark.png`)
  await page.evaluate(() => window.qa.init({ theme: { mode: 'light', tokens: { 'color.background': '#ffffff', 'color.foreground': '#18181b', 'color.muted': '#f4f4f5', 'color.mutedForeground': '#71717a', 'color.secondary': '#f4f4f5', 'color.secondaryForeground': '#18181b', 'color.primary': '#18181b', 'color.primaryForeground': '#ffffff', 'color.border': '#e4e4e7', 'color.input': '#e4e4e7', 'color.accent': '#f4f4f5', 'color.accentForeground': '#18181b' } } }))
  await settledTextColor('rgb(24, 24, 27)')
  for (const width of [820, 390]) {
    await page.setViewportSize({ width, height: 900 })
    assert.ok(await view.locator('html').evaluate(el => el.scrollWidth <= el.clientWidth + 1))
    await settle()
    await checkActions()
    if (width === 390) assert.ok(await view.locator('.asset-card-menu').evaluateAll(elements => elements.every(element => getComputedStyle(element).opacity === '1')), 'Narrow screens keep all row actions visible')
    if (output) await capture(`${output}/${width}.png`)
  }
  await page.setViewportSize({ width: 1487, height: 1005 })
  await view.getByRole('textbox', { name: '搜索资产名称' }).fill('没有这个资产')
  await view.getByRole('heading', { name: '没有匹配的资产', exact: true }).waitFor()
  await view.getByRole('textbox', { name: '搜索资产名称' }).fill('')
  await view.getByRole('button', { name: '极端天气预警态势分析看板', exact: true }).waitFor()
  const scopes = view.getByRole('navigation', { name: '资产范围' })
  // Blurring search persists the old query while the click opens Projects.
  // Deliberately acknowledge that old navigation last, then verify Projects stays open.
  delayAssetNavigation = true
  const searchPersisted = page.waitForResponse(response => response.request().postDataJSON()?.payload?.parameters?.assetSection === 'assets')
  await scopes.getByRole('button', { name: '所有项目', exact: true }).click()
  await searchPersisted
  delayAssetNavigation = false
  await Promise.all([
    page.waitForResponse(response => response.request().postDataJSON()?.payload?.target === 'assistant.project'),
    view.locator('.asset-kind-project').getByRole('button', { name: 'Live Dashboard 项目', exact: true }).click()
  ])
  assert.ok(commands.some(item => item.payload?.target === 'assistant.project' && item.payload.projectId === projectId))
  // A retained shared URL in a private conversation returns to Project assets.
  const sharedReads=()=>calls.filter(call=>call.actionKey==='available-dashboards'&&call.input?.origin==='shared').length
  const normalized=page.waitForResponse(response=>response.request().postDataJSON()?.payload?.parameters?.assetSection==='assets')
  await page.evaluate(()=>window.qa.init({query:{parameters:{assetSection:'shared'}}}))
  await normalized
  await view.getByRole('button', {name:'极端天气预警态势分析看板',exact:true}).waitFor()
  assert.equal(sharedReads(),0,'Stale private-context URL must not fetch shared assets')
  // Empty authorized groups still have the group tab; scope changes recheck the host flag.
  context.sharedAvailable=true
  await page.evaluate(()=>window.qa.reset())
  await scopes.getByRole('button', {name:'共享给本群',exact:true}).waitFor()
  await scopes.getByRole('button', { name: '共享给本群', exact: true }).click()
  await view.locator('.asset-empty').waitFor()
  assert.equal(sharedReads(),1)
  if(output)await capture(`${output}/group-shared.png`)
  context.sharedAvailable=false
  await page.evaluate(()=>window.qa.reset())
  await scopes.getByRole('button', {name:'共享给本群',exact:true}).waitFor({state:'detached'})
  await view.getByRole('button', { name: '极端天气预警态势分析看板', exact: true }).waitFor()
  assert.equal(sharedReads(),1,'Leaving a group must not read the old shared scope')
  const reads = dashboardReads()
  await page.evaluate(() => window.qa.init({ query: { parameters: { assetLayout: 'list' } } }))
  await view.locator('.asset-list').first().waitFor()
  assert.equal(dashboardReads(), reads)
  const refreshed = page.waitForResponse(response => response.request().postDataJSON()?.actionKey === 'dashboards')
  await view.getByRole('button', { name: '刷新', exact: true }).click()
  await refreshed
  await view.getByRole('button', { name: '极端天气预警态势分析看板', exact: true }).waitFor()
  assert.equal(dashboardReads(), reads + 1, 'Manual refresh must still fetch new data')
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ passed: true, checks: ['group-only shared tab', 'stale shared URL normalized', 'group scope transitions', 'header button density/geometry', 'default grouped list', 'keyboard collapse/expand', 'single title per asset in list/grid', 'search/empty state', 'projects/shared scopes', 'no combo selector', 'full card open', 'file open', 'folder navigation', 'folder creation', 'cache on layout/back', 'tab return preserves reads/DOM/collapse/scroll', 'explicit refresh', 'reflected navigation', 'dark mode', 'tablet', 'mobile', 'no page errors'] }))
} finally { await browser.close(); server.close() }
