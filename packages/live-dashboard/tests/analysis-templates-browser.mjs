import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdir} from 'node:fs/promises'
const require=createRequire(import.meta.url),{chromium}=require('playwright-core'),{templates}=require('../examples/analysis-templates/analysis-template-content.cjs'),{preview}=require('../examples/analysis-templates/analysis-template-preview.cjs')
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[]
page.on('pageerror',e=>errors.push(e.message));const output=process.env.TEMPLATE_SCREENSHOTS;if(output)await mkdir(output,{recursive:true})
try{
 for(const spec of templates){
  await page.setContent(preview(spec));await page.locator('body[data-state="ready"]').waitFor()
  assert.equal(await page.locator('.kpi').count(),4);assert.ok(await page.locator('.panel').count()>=4)
  const original=await page.locator('#panels').innerText()
  if(spec.filter){await page.locator('#filter').selectOption({index:1});assert.notEqual(await page.locator('#panels').innerText(),original);await page.locator('#refresh').click();assert.notEqual(await page.locator('#filter').inputValue(),'');await page.locator('#filter').selectOption('');assert.equal(await page.locator('#panels').innerText(),original)}
  else{await page.locator('#scheme').selectOption('growth');assert.notEqual(await page.locator('#panels').innerText(),original);await page.locator('#scheme').selectOption('balanced')}
  await page.locator('summary').click();assert.ok(await page.locator('details tbody tr').count()>0)
  for(const width of [390,768,1440]){await page.setViewportSize({width,height:1000});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));if(output)await page.screenshot({path:`${output}/${spec.key}-${width}.png`,fullPage:true})}
  await page.evaluate(()=>document.documentElement.dataset.theme='dark');assert.equal(await page.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(16, 24, 32)')
  await page.evaluate(()=>{window.previewDataset={...previewDataset,rows:[]};xpertLiveArtifact.refresh()});await page.locator('body[data-state="empty"]').waitFor();assert.equal(await page.locator('.kpi').count(),0)
  await page.evaluate(()=>{window.previewDataset.completeness.truncated=true;xpertLiveArtifact.refresh()});await page.locator('body[data-state="error"]').waitFor();assert.equal(await page.locator('.panel').count(),0)
 }
 // Dataset strings must stay text even when delivered by an authorized source.
 const s=templates[0],rows=s.rows.map(row=>Object.fromEntries(s.fields.map(([key],i)=>[key,row[i]])));rows[0].channel='<img src=x onerror="window.pwned=1">'
 await page.setContent(preview(s,{rows}));await page.locator('body[data-state="ready"]').waitFor();assert.equal(await page.locator('#panels img').count(),0);assert.equal(await page.evaluate(()=>window.pwned),undefined)
 assert.deepEqual(errors,[]);console.log('6 HTML dashboards: metrics, filters/weights, refresh, details, 390/768/1440, dark, empty, truncated, escaped labels passed')
}finally{await browser.close()}
