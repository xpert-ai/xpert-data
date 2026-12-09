import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {validateDocument} from '../sandbox-actions/validate.mjs'
const require=createRequire(import.meta.url),{chromium}=require('playwright-core'),{templates}=require('../scripts/analysis-template-content.cjs'),{html}=require('../scripts/analysis-template-html.cjs')
const browser=await chromium.launch({headless:true}),host=fileURLToPath(new URL('../dist/sandbox-actions/bundle/host.js',import.meta.url))
try{for(const s of templates){
 const context={title:s.title,inputs:{data:{bindingId:'data',datasetId:'data',fields:Object.fromEntries(s.fields.map(([key])=>[key,'mapped_'+key])),synthetic:true}},parameters:{}}
 const document=html(s).replace('<head>','<head><script type="application/json" id="xpert-template-context">'+JSON.stringify(context)+'</script>')
 const rows=s.rows.map(row=>Object.fromEntries(s.fields.map(([key],i)=>['mapped_'+key,row[i]])))
 const result=await validateDocument({html:document,context:{bindingIds:['data'],defaults:{},theme:'light',locale:'zh-Hans'},parameters:{data:[]},datasets:{data:{rows,completeness:{scope:'full_query_result',truncated:false}}}},browser,host)
 assert.equal(result.ok,true,JSON.stringify({template:s.key,errors:result.errors}))
 const page=await browser.newPage({viewport:{width:1440,height:900}})
 const dataset={rows,completeness:{scope:'full_query_result',truncated:false}}
 await page.exposeFunction('queryTemplate',async()=>dataset)
 await page.setContent('<iframe style="width:100%;height:880px;border:0"></iframe>');await page.addScriptTag({path:host})
 await page.evaluate(({html})=>{DocumentHost.installArtifactDocumentFramePolicy(document);window.host=DocumentHost.mountArtifactDocument(document.querySelector('iframe'),{html,context:{bindingIds:['data'],defaults:{},theme:'light',locale:'zh-Hans'},query:request=>window.queryTemplate(request)})},{html:document})
 const frame=page.frameLocator('iframe');await frame.locator('body[data-state="ready"]').waitFor();assert.equal(await frame.locator('.kpi').count(),4)
 const before=await frame.locator('#panels').innerText();await page.evaluate(()=>window.host.refresh());assert.equal(await frame.locator('#panels').innerText(),before)
 await page.close();console.log(s.key+': HTML Runtime preflight + mapped fields + rendered panels + host refresh passed')
}}finally{await browser.close()}
