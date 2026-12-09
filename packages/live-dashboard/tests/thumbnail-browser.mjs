import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { renderThumbnail } from '../dist/sandbox-actions/thumbnail/bundle/render.mjs'
const require = createRequire(import.meta.url)
const { toDataAnalyticsPayload } = require('../dist/lib/renderer.js')
const manifest = require('../examples/postgres-sales.json')
const root = new URL('../dist/sandbox-actions/thumbnail/bundle/', import.meta.url)
const browser = await chromium.launch({ headless: true })
const out = process.env.ASSET_EVIDENCE
try {
  const html = '<html><body style="margin:0;background:#071426;color:#fff;font:40px sans-serif;padding:50px"><h1>Regional sales</h1><output></output><canvas width="900" height="460"></canvas><script>const live=xpertLiveArtifact;live.subscribe("sales",d=>{document.querySelector("output").textContent="Revenue "+d.rows[0].amount;const c=document.querySelector("canvas").getContext("2d");c.fillStyle="#20bec9";c.fillRect(60,100,160,320);c.fillStyle="#8056ef";c.fillRect(290,200,160,220)});live.query("sales",{});</script></body></html>'
  const image = await renderThumbnail({ html, context: { bindingIds: ['sales'], defaults: {}, theme: 'light', locale: 'en' }, datasets: { sales: { rows: [{ amount: 120 }] } } }, browser, fileURLToPath(new URL('host.js', root)), '')
  const page = await browser.newPage()
  await page.setContent(`<img src="data:image/jpeg;base64,${image.toString('base64')}">`)
  const pixels = await page.locator('img').evaluate(async img => { await img.decode(); const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;const c=canvas.getContext('2d');c.drawImage(img,0,0);return {width:canvas.width,height:canvas.height,cyan:c.getImageData(0,0,canvas.width,canvas.height).data.reduce((sum,v,i,a)=>sum+(i%4===0&&v<60&&a[i+1]>150&&a[i+2]>150?1:0),0)} })
  assert.deepEqual([pixels.width,pixels.height], [600,400]); assert.ok(image.length > 3000 && image.length < 250000)
  assert.ok(pixels.cyan>1000, 'Capture must contain the rendered canvas, not an empty frame')
  const dataset = { datasetId: manifest.bindings[0].output.datasetId, fields: [{id:'region',label:'Region',logicalType:'string'},{id:'amount',label:'Sales',logicalType:'float64'}], rows: [{region:'East',amount:120},{region:'West',amount:90}], completeness:{truncated:false} }
  const standard = await renderThumbnail({ payload: toDataAnalyticsPayload(manifest,[dataset]) }, browser, fileURLToPath(new URL('host.js',root)), await readFile(new URL('renderer.html',root),'utf8'))
  assert.ok(standard.length > 3000)
  if(out){await mkdir(out,{recursive:true});await writeFile(`${out}/thumbnail-html.jpg`,image);await writeFile(`${out}/thumbnail-standard.jpg`,standard)}
  console.log(JSON.stringify({passed:true,dimensions:[600,400],htmlBytes:image.length,standardBytes:standard.length}))
} finally {await browser.close()}
