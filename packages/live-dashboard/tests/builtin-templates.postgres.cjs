require('reflect-metadata')
const {test}=require('node:test'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto')
const {DataSource}=require('typeorm'),{entities}=require('./library-v2-fixture.cjs'),{executionFixture}=require('./library-execution-fixture.cjs')
const {LibraryBuiltinTemplatesService}=require('../dist/lib/library/builtin-templates.service')
const entries=require('../src/lib/library/catalog-blueprints.json').filter(e=>e.kind==='analysis-template')
const url=process.env.LIVE_DASHBOARD_LIBRARY_TEST_DATABASE_URL
test('six bundled templates prepare and save real drafts through the existing services', {skip:!url},async t=>{
 const schema='builtin_'+randomUUID().replaceAll('-',''),db=new DataSource({type:'postgres',url,schema,entities:entities.LIBRARY_V2_ENTITIES,synchronize:false,extra:{options:`-c search_path=${schema},public`}})
 await db.initialize();await db.query(`CREATE SCHEMA "${schema}"`);await db.synchronize()
 t.after(async()=>{await db.query(`DROP SCHEMA "${schema}" CASCADE`);await db.destroy()})
 for(const entry of entries)await t.test(entry.key,async()=>{
  const f=await executionFixture(db),service=new LibraryBuiltinTemplatesService(f.catalog,f.transfers,f.tasks),request={key:entry.key,requestId:randomUUID(),title:entry.translations.en.title}
  const before=await f.catalog.versions.count();await service.read(f.context,entry.key);assert.equal(await f.catalog.versions.count(),before)
  const draft=await service.prepare(f.context,request),repeat=await service.prepare(f.context,request)
  assert.deepEqual(draft,repeat);assert.equal(await f.catalog.versions.count(),before+2);assert.equal(f.jobs.size,0)
  const recipe=JSON.parse(f.runtime.state.files.get(draft.workspaceFiles[0].path).toString())
  assert.match(recipe.action.arguments.title,/Demo/)
  const pending=await f.execution.instantiate(f.context,recipe.action.arguments,['file.table']);await f.run(pending)
  const result=await f.execution.status(f.context,pending.executionId),saved=await f.host.service.open(f.context,result.dashboard.artifactId)
  assert.equal(result.state,'succeeded');assert.equal(saved.draftRevision,1);assert.equal(saved.isDraft,true)
  assert.equal(saved.manifest.templateOrigin.template.logicalId,entry.logicalId);assert.equal(saved.manifest.presentation.type,'html')
  assert.match(saved.manifest.presentation.html,/xpert-template-context/)
  assert.equal((await f.execution.instantiate(f.context,recipe.action.arguments,['file.table'])).dashboard.artifactId,result.dashboard.artifactId)
  // Reuse the actual typed binding as an authorized project dataset, with explicit revision.
  const resolved=await f.resolution.template(f.context,recipe.action.arguments)
  const bound=await f.bindings.bind(f.context,resolved.inputs[0],resolved.template.content.inputSlots[0],randomUUID())
  const id=randomUUID(),record={artifactId:id,revision:1,definition:{binding:bound.binding,controls:{}}}
  f.custom.set(id,record)
  const own={...request,requestId:randomUUID(),title:'My analysis',inputs:[{...resolved.inputs[0],source:{type:'dataset',artifactId:id,revision:1}}]}
  const ownDraft=await service.prepare(f.context,own),ownRecipe=JSON.parse(f.runtime.state.files.get(ownDraft.workspaceFiles[0].path).toString())
  assert.equal(ownRecipe.action.arguments.title,'My analysis')
  assert.equal(ownRecipe.action.arguments.inputs[0].source.artifactId,id)
  const ownPending=await f.execution.instantiate(f.context,ownRecipe.action.arguments,['file.table']);await f.run(ownPending)
  assert.equal((await f.execution.status(f.context,ownPending.executionId)).state,'succeeded')
  record.revision=2
  await assert.rejects(service.prepare(f.context,{...own,requestId:randomUUID()}),/DATASET_CONFLICT/)
  f.custom.delete(id)
  await assert.rejects(service.prepare(f.context,{...own,requestId:randomUUID()}),/DATASET_DENIED/)
  const row=await f.catalog.versions.findOneBy({logicalId:entry.logicalId,ownerId:f.context.userId})
  await f.catalog.versions.update(row.id,{sha256:'0'.repeat(64)})
  await assert.rejects(service.prepare(f.context,{...request,requestId:randomUUID()}),/VERSION_CONFLICT/)
 })
 await t.test('denied scopes and explicit unavailable data never fall back to demo data',async()=>{
  const f=await executionFixture(db),service=new LibraryBuiltinTemplatesService(f.catalog,f.transfers,f.tasks)
  const request={key:entries[0].key,requestId:randomUUID(),title:'Own data',inputs:[{slot:'data',mapping:{channel:'channel',current:'current',previous:'previous',change:'change'},source:{type:'dataset',artifactId:randomUUID(),revision:2}}]}
  await assert.rejects(service.prepare({...f.context,readonly:true},request),/DENIED/)
  await assert.rejects(service.prepare(f.context,request),/DATASET_DENIED/)
  assert.equal(f.jobs.size,0)
 })
})
