// Generated production iframe in a synthetic host. Installed acceptance is recorded separately.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { verifyDist } from '../scripts/dist-manifest.mjs'
await verifyDist(fileURLToPath(new URL('..', import.meta.url)))
const { chromium } = createRequire(`${process.argv[2]}/package.json`)('playwright-core')
const server=spawn(process.execPath,[fileURLToPath(new URL('./workbench-host.cjs',import.meta.url))],{env:{...process.env,PORT:'0',DASHBOARD_FIXTURE_SHARED:'true'},stdio:['ignore','pipe','pipe']})
let browser
try {
  const url=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Host timeout')),15000);server.stdout.on('data',data=>{const match=String(data).match(/Acceptance host: (http:\/\/127\.0\.0\.1:\d+)/);if(match){clearTimeout(timer);resolve(match[1])}});server.stderr.on('data',data=>process.stderr.write(data))})
  browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1000,height:700}})
  const requests=[],errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('request',request=>{if(request.url().endsWith('/rpc')&&request.method()==='POST'){const message=request.postDataJSON();if(['projects','available-dashboards'].includes(message.actionKey))requests.push(message)}})
  await page.goto(url)
  const view=page.frameLocator('#view'),picker=view.getByRole('combobox',{name:'选择项目和看板',exact:true}),menu=view.getByRole('dialog',{name:'选择项目和看板',exact:true})
  if(!await menu.isVisible()) await picker.click()
  await menu.getByRole('option',{name:'库存透视 · 授权共享看板',exact:true}).waitFor()
  await menu.getByRole('option',{name:/项目 01/}).waitFor()
  const first=requests.length
  for(let i=0;i<3;i++){
    await menu.getByRole('combobox',{name:'搜索项目',exact:true}).press('Escape');await menu.waitFor({state:'hidden'})
    await picker.click();await menu.getByRole('option',{name:'库存透视 · 授权共享看板',exact:true}).waitFor()
    // Observe beyond the hooks' 80/200ms request debounce window.
    await page.waitForTimeout(250)
    assert.equal(requests.length,first,'reopening must not re-fetch either list')
    assert.equal(await menu.getByText('加载中…',{exact:true}).count(),0)
  }
  await menu.getByRole('combobox',{name:'搜索项目',exact:true}).press('Escape')
  await view.getByRole('button',{name:'刷新',exact:true}).click()
  await picker.click();await menu.getByRole('option',{name:'库存透视 · 授权共享看板',exact:true}).waitFor()
  await menu.getByRole('option',{name:/项目 01/}).waitFor()
  assert.ok(requests.length>first,'explicit refresh invalidates lists')
  const refreshed=requests.length
  await menu.getByRole('combobox',{name:'搜索项目',exact:true}).press('Escape')
  // Merely spending time away from the popover does not expire its results.
  await page.clock.install();await page.clock.fastForward(600000)
  await picker.click();await menu.getByRole('option',{name:'库存透视 · 授权共享看板',exact:true}).waitFor()
  await page.clock.runFor(250)
  assert.equal(requests.length,refreshed,'elapsed time alone must not reload lists')
  assert.deepEqual(errors,[])
  console.log(JSON.stringify({passed:true,firstRequests:first,reopenRequests:0,manualRefresh:true,noTimeBasedExpiry:true}))
} finally { await browser?.close();if(server.exitCode===null){server.kill();await once(server,'exit')} }
