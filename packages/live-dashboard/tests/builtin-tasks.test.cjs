const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { decodePackage, reference } = require('../dist/lib/library/archive.js')
const { LibraryBuiltinTasksService } = require('../dist/lib/library/builtin-tasks.service.js')
const { LibraryTaskPreparationService } = require('../dist/lib/library/task-preparation.service.js')
const { DashboardLibraryViewProvider } = require('../dist/lib/library-view.provider.js')
const blueprints = require('../dist/lib/library/catalog-blueprints.json').filter(item => item.kind === 'example-task')

test('each bundled example contains exactly its task and full dependency graph', () => {
  for (const entry of blueprints) {
    const archive = decodePackage(readFileSync(`${__dirname}/../dist/builtin-tasks/${entry.key}.zip`))
    assert.equal(archive.roots.length, 1)
    assert.equal(archive.roots[0].logicalId, entry.logicalId)
    assert.equal(archive.resources.filter(item => item.kind === 'example-task').length, 1)
    const task = archive.resources.find(item => item.kind === 'example-task')
    assert.equal(task.catalogKey, entry.key)
    assert.equal(task.content.dataRequirement.mode, entry.dataMode)
    if (entry.dataMode === 'demo') assert.ok(archive.resources.some(item => item.kind === 'public-dataset'))
    else assert.equal(archive.resources.some(item => item.kind === 'public-dataset'), false, 'never replace external data with a demo dataset')
  }
})

function fixture() {
  const context = { tenantId: randomUUID(), organizationId: randomUUID(), userId: randomUUID(), hostId: randomUUID() }
  const rows = [], calls = [], jobs = new Map()
  let deny = false, fail = false
  const catalog = {
    async actor(ctx, write) { assert.equal(write, true); if (deny) throw Error('ACCESS_DENIED'); return { tenantId: ctx.tenantId, organizationId: ctx.organizationId, ownerId: ctx.userId } },
    versions: { async findOneBy(where) { return rows.find(row => Object.entries(where).every(([key,value]) => row[key] === value)) ?? null } }
  }
  const transfers = {
    async prepare(ctx, bytes, mode, requestId) { assert.equal(mode, 'reuse'); calls.push({ type: 'import', requestId }); jobs.set(requestId, { ctx, archive: decodePackage(bytes) }); return { importId: requestId } },
    async commit(ctx, id) {
      if (fail) { fail = false; throw Error('STORAGE_UNAVAILABLE') }
      assert.equal(jobs.get(id).ctx, ctx)
      for (const document of jobs.get(id).archive.resources) rows.push({ ...await catalog.actor(ctx, true), ...reference(document), id: randomUUID(), state: 'ready' })
    }
  }
  const tasks = { async prepare(ctx, releaseId, requestId) { calls.push({ type: 'task', ctx, releaseId, requestId }); return { text: 'Task', workspaceFiles: [], skillNames: [] } } }
  return { context, rows, calls, jobs, service: new LibraryBuiltinTasksService(catalog, transfers, tasks), deny: () => deny = true, fail: () => fail = true }
}
test('start imports only the selected graph privately and reuses exact versions on subsequent starts', async () => {
  const f = fixture(), requestId = randomUUID()
  await f.service.prepare(f.context, 'hotel-operations', requestId)
  assert.equal(f.calls[0].type, 'import')
  assert.equal(f.calls[1].type, 'task')
  assert.equal(f.calls[1].ctx, f.context)
  assert.equal(f.calls[1].requestId, requestId)
  const size = f.rows.length
  await f.service.prepare(f.context, 'hotel-operations', randomUUID())
  assert.equal(f.calls.filter(item => item.type === 'import').length, 1)
  assert.equal(f.rows.length, size)
  await f.service.prepare({ ...f.context, userId: randomUUID() }, 'hotel-operations', randomUUID())
  assert.equal(f.calls.filter(item => item.type === 'import').length, 2)
  assert.equal(f.rows.length, size * 2)
})
test('permissions, invalid keys and conflicting versions never start or overwrite tasks', async () => {
  const f = fixture()
  await assert.rejects(f.service.prepare(f.context, '../../package', randomUUID()), /BUILTIN_TASK_UNKNOWN/)
  assert.equal(f.calls.length, 0)
  await f.service.prepare(f.context, 'hotel-operations', randomUUID())
  f.rows.find(row => row.logicalId === blueprints[0].logicalId).sha256 = '0'.repeat(64)
  const count = f.calls.length
  await assert.rejects(f.service.prepare(f.context, 'hotel-operations', randomUUID()), /VERSION_CONFLICT/)
  assert.equal(f.calls.length, count)
  f.deny()
  await assert.rejects(f.service.prepare(f.context, 'weather-alerts', randomUUID()), /ACCESS_DENIED/)
  assert.equal(f.calls.length, count)
})

test('updated public-data tasks preserve old imports and reuse the new immutable version', async () => {
  const f = fixture()
  for (const entry of blueprints.filter(item => item.dataMode === 'web')) {
    const archive = decodePackage(readFileSync(`${__dirname}/../dist/builtin-tasks/${entry.key}.zip`))
    const root = archive.roots[0]
    assert.equal(root.version, '2.1.0')
    const old = { tenantId: f.context.tenantId, organizationId: f.context.organizationId, ownerId: f.context.userId, logicalId: root.logicalId, version: '2.0.0',
      sha256: 'a'.repeat(64), id: randomUUID(), state: 'ready' }
    f.rows.push(old)
    await f.service.prepare(f.context, entry.key, randomUUID())
    assert.equal(old.version, '2.0.0'); assert.equal(old.sha256, 'a'.repeat(64))
    const installed = f.rows.find(row => row.logicalId === root.logicalId && row.version === root.version)
    assert.equal(installed.sha256, root.sha256)
    assert.equal(f.calls.at(-1).releaseId, installed.id)
    const imports = f.calls.filter(call => call.type === 'import').length
    await f.service.prepare(f.context, entry.key, randomUUID())
    assert.equal(f.calls.filter(call => call.type === 'import').length, imports)
  }
})
test('an interrupted preparation can retry the same request without inserting a partial task', async () => {
  const f = fixture(), id = randomUUID(); f.fail()
  await assert.rejects(f.service.prepare(f.context, 'weather-alerts', id), /STORAGE_UNAVAILABLE/)
  assert.equal(f.calls.filter(item => item.type === 'task').length, 0)
  await f.service.prepare(f.context, 'weather-alerts', id)
  assert.equal(f.calls.filter(item => item.type === 'task').length, 1)
  assert.equal(f.jobs.size, 1)
})
test('view exposes a strict builtin start action through existing host contracts', async () => {
  const f = fixture(), requestId = randomUUID()
  const provider = new DashboardLibraryViewProvider(null, null, null, null, null, null, null, f.service)
  assert.ok(provider.getViewManifests({ hostType: 'agent' }, 'agent.workbench')[0].actions.some(item => item.key === 'resource-prepare-builtin-task'))
  const result = await provider.executeViewAction(f.context, 'explore', 'resource-prepare-builtin-task', { input: { key: 'hotel-operations', requestId } })
  assert.equal(result.success, true)
  await assert.rejects(provider.executeViewAction(f.context, 'explore', 'resource-prepare-builtin-task', { input: { key: 'hotel-operations', requestId, ownerId: randomUUID() } }))
})

test('template recipe writes honor the host Assistant policy and the active project', async () => {
  const archive = decodePackage(readFileSync(`${__dirname}/../dist/builtin-tasks/hotel-operations.zip`))
  const root = archive.resources.find(item => item.kind === 'example-task'), writes = []
  const catalog = { async actor() {}, async resolve(_ctx,id) { return { document: archive.resources.find(item=>item.logicalId===id) } },
    async closure() { return { rows: archive.resources.map(item=>({id:item.logicalId})), resources: archive.resources } },
    files: { async read(_actor, descriptor) { return archive.blobs.get(descriptor.sha256) } } }
  const { LibraryExecutionResolution } = require('../dist/lib/library/execution-resolution')
  const resolution = new LibraryExecutionResolution(catalog, {has:()=>true})
  const runtime = { require() { return { async writeRuntimeBuffer(input) {
    // A shared Assistant rejects an explicitly private projection (the installed host regression).
    if (input.catalog === 'user-xperts') throw Error('WORKSPACE_FILE_ACCESS_DENIED')
    writes.push(input); return { workspacePath: `/workspace/${input.fileName}` }
  } } } }
  const { LibraryDatasetBindingService } = require('../dist/lib/library/dataset-binding.service.js')
  const tasks = new LibraryTaskPreparationService(resolution, new LibraryDatasetBindingService(catalog, null, runtime), runtime)
  const ctx = { hostType: 'agent', hostId: randomUUID(), tenantId: randomUUID(), organizationId: randomUUID(), userId: randomUUID() }
  const draft = await tasks.prepare(ctx, root.logicalId, randomUUID())
  assert.equal(draft.workspaceFiles.at(-1).name, 'authoring-reference.json')
  const html = writes.find(item => item.fileName === 'reference.html')
  assert.match(draft.text, /sandbox_read_file.*reference\.html.*complete source/s)
  assert.match(draft.text, /layout, primary charts and interactions/)
  assert.match(html.buffer.toString(), /plot-month/)
  assert.equal(JSON.parse(writes[0].buffer).length, 720)
  assert.equal(JSON.parse(writes.at(-1).buffer).action, undefined)
  assert.match(draft.text, /dashboard_create_html/)
  assert.equal(writes[0].xpertId, ctx.hostId)
  const projectId = randomUUID()
  await tasks.prepare({ ...ctx, runtimeScope: { projectId } }, root.logicalId, randomUUID())
  assert.equal(writes.at(-1).catalog, 'projects'); assert.equal(writes.at(-1).projectId, projectId)
})

test('project Agent exposes the HTML authoring tool without a template execution tool', () => {
  const { DashboardMiddleware } = require('../dist/lib/middleware')
  const tools = new DashboardMiddleware({}).createMiddleware({}, { xpertId: randomUUID(), projectId: randomUUID() }).tools
  assert.ok(tools.some(tool => tool.name === 'dashboard_create_html'))
  assert.ok(!tools.some(tool => tool.name === 'dashboard_instantiate_template'))
})
