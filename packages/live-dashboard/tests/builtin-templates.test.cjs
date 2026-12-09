const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { randomUUID } = require('node:crypto')
const { decodePackage, reference } = require('../dist/lib/library/archive')
const { LibraryBuiltinTemplatesService } = require('../dist/lib/library/builtin-templates.service')
const entries = require('../src/lib/library/catalog-blueprints.json').filter(e=>e.kind==='analysis-template')
test('six executable analysis packages have typed, unique demo rows and complete chart mappings', () => {
 assert.equal(entries.length,6)
 for(const entry of entries){
  const pack=decodePackage(readFileSync(`${__dirname}/../dist/builtin-templates/${entry.key}.zip`))
  const template=pack.resources.find(r=>r.kind==='analysis-template'),data=pack.resources.find(r=>r.kind==='public-dataset')
  assert.equal(template.logicalId,entry.logicalId);assert.equal(pack.roots[0].sha256,reference(template).sha256)
  assert.equal(template.assets[0].mimeType,'image/png');assert.equal(pack.blobs.get(template.assets[0].sha256).subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(pack.resources.length,2);assert.equal(template.content.presentation.type,'html')
  const rows=JSON.parse(pack.blobs.get(data.assets[0].sha256).toString()),slot=template.content.inputSlots[0]
  assert.equal(new Set(rows.map(row=>JSON.stringify(slot.grain.map(key=>row[key])))).size,rows.length)
  for(const field of slot.fields)for(const row of rows)assert.equal(typeof row[field.role],field.logicalType==='string'?'string':'number')
  assert.ok(template.assets.some(a=>a.purpose==='document'));assert.equal(template.version,'1.2.0');assert.equal(data.provenance.kind,'synthetic')
 }
})
test('preview is read-only and validates the key and actor before reading a bundle', async()=>{
 let allowed=true,writes=0
 const service=new LibraryBuiltinTemplatesService({async actor(){if(!allowed)throw Error('DENIED')}},{prepare(){writes++}}, {})
 const detail=await service.read({},entries[0].key)
 assert.equal(detail.document.kind,'analysis-template');assert.equal(writes,0)
 assert.equal(detail.capabilities.canPublish,false)
 await assert.rejects(service.read({},'../../package'),/UNKNOWN/)
 allowed=false;await assert.rejects(service.read({},entries[0].key),/DENIED/)
})
