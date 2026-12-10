const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { decodePackage } = require('../dist/lib/library/archive')
const { LibraryExecutionResolution } = require('../dist/lib/library/execution-resolution')
const { LibraryDatasetBindingService } = require('../dist/lib/library/dataset-binding.service')
const { LibraryTaskPreparationService } = require('../dist/lib/library/task-preparation.service')

function fixture() {
  const archive = decodePackage(readFileSync(`${__dirname}/../dist/builtin-tasks/hotel-operations.zip`))
  const task = archive.resources.find(item => item.kind === 'example-task')
  const context = { hostType: 'agent', hostId: randomUUID(), tenantId: randomUUID(), organizationId: randomUUID(), userId: randomUUID() }
  const definition = { schema: 'xpert.live-dashboard.dataset', id: randomUUID(), name: 'Selected dataset', description: '',
    binding: structuredClone(require('../examples/postgres-sales.json').bindings[0]), controls: { region: 'East' } }
  const record = { artifactId: randomUUID(), revision: 3, definition }
  const state = { denied: false, changeDuringWrite: false, writes: [] }
  const catalog = {
    async actor() { return { tenantId: context.tenantId, organizationId: context.organizationId, ownerId: context.userId } },
    async resolve(_context, id) { return { document: archive.resources.find(item => item.logicalId === id) } },
    async closure() { return { rows: archive.resources.map(item => ({ id: item.logicalId })), resources: archive.resources } },
    files: { async read(_actor, descriptor) { return archive.blobs.get(descriptor.sha256) } }
  }
  const runtime = { has: () => true, require: () => ({ async writeRuntimeBuffer(input) {
    state.writes.push(input)
    if (state.changeDuringWrite) record.revision = 4
    return { workspacePath: `/workspace/${input.folder}/${input.fileName}` }
  } }) }
  const datasets = { async open(ctx, id) {
    assert.equal(ctx, context)
    assert.equal(id, record.artifactId)
    if (state.denied) throw Error('DATASET_DENIED')
    return structuredClone(record)
  } }
  const service = new LibraryTaskPreparationService(new LibraryExecutionResolution(catalog, runtime),
    new LibraryDatasetBindingService(catalog, datasets, runtime), runtime)
  const input = { releaseId: task.logicalId, requestId: randomUUID(), title: 'Selected analysis',
    inputs: [{ slot: 'bookings', mapping: { booking_id: 'region' }, source: { type: 'dataset', artifactId: record.artifactId, revision: 3 } }] }
  return { service, context, input, record, state }
}

test('template handoff carries the exact selected Dataset binding and filter defaults without demo data', async () => {
  const f = fixture()
  const draft = await f.service.prepareTemplate(f.context, f.input)
  const reference = JSON.parse(f.state.writes.find(file => file.fileName === 'authoring-reference.json').buffer)
  assert.deepEqual(reference.datasets[f.record.artifactId], {
    artifactId: f.record.artifactId, revision: 3, ...f.record.definition
  })
  assert.deepEqual(reference.inputs, f.input.inputs)
  assert.deepEqual(draft.workspaceFiles.map(file => file.name), ['reference.html', 'authoring-reference.json'])
})

test('template handoff rejects a selected Dataset that changed while references were prepared', async () => {
  const f = fixture()
  f.state.changeDuringWrite = true
  await assert.rejects(f.service.prepareTemplate(f.context, f.input), /DATASET_CONFLICT/)
})

test('template handoff never exposes a denied Dataset or substitutes bundled demo rows', async () => {
  const f = fixture()
  f.state.denied = true
  await assert.rejects(f.service.prepareTemplate(f.context, f.input), /DATASET_DENIED/)
  assert.equal(f.state.writes.length, 0)
})
