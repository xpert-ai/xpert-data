// Regenerate screenshots only when authored template content changes; builds read committed PNGs.
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const require = createRequire(import.meta.url)
const { templates } = require('../examples/analysis-templates/analysis-template-content.cjs')
const { preview } = require('../examples/analysis-templates/analysis-template-preview.cjs')
const directory = new URL('../assets/library/catalog/', import.meta.url)
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
export async function readTemplateCover(spec) {
 const key=`analysis-template-${spec.key}`, locks=JSON.parse(await readFile(new URL('analysis-covers.json',directory)))
 const bytes=await readFile(new URL(`${key}.png`,directory)),lock=locks[key]
 if(lock?.source!==hash(preview(spec))||lock?.png!==hash(bytes))throw Error(`Stale cover ${key}; regenerate with node scripts/template-covers.mjs`)
 return bytes
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const {chromium}=await import('playwright-core'),browser=await chromium.launch({headless:true}),locks={}
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1})
  for(const spec of templates){
   const key=`analysis-template-${spec.key}`,source=preview(spec)
   await page.setContent(source);await page.locator('body[data-state="ready"]').waitFor();await page.evaluate(()=>document.fonts.ready)
   const bytes=await page.screenshot({type:'png'})
   await writeFile(new URL(`${key}.png`,directory),bytes);locks[key]={source:hash(source),png:hash(bytes)}
  }
  await writeFile(new URL('analysis-covers.json',directory),JSON.stringify(locks,null,2)+'\n')
  console.log(`Rendered ${templates.length} covers from the actual dashboard HTML and demo Dataset`)
 }finally{await browser.close()}
}
