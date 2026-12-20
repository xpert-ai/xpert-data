const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { DashboardMiddleware } = require('../dist/lib/middleware.js')
const { setup } = require('./service-fixture.cjs')
const example = require('../examples/postgres-sales.json')

async function projectCreation(backend = setup(), options = {}) {
  const { tenantId, organizationId, userId, hostId } = backend.context
  const projectId = options.projectId ?? 'project'
  const access = { projectId, role: 'owner', canManage: true }
  backend.capabilities['platform.project.access'] = {
    assertAssistant: async () => access, assertEdit: async () => access, listReadable: async () => [access]
  }
  backend.capabilities['platform.analytics'].discover = async () => ({
    items: [], queryContract: { operation: 'query', contractVersion: 1, payloadSchema: {} }
  })
  const path = options.path ?? 'dashboards/hotel-operations.html'
  const files = new Map([[path, Buffer.from('<html><body>Hotel</body></html>')]])
  backend.capabilities['platform.workspace.files'].readRuntimeBuffer = async path => ({ buffer: files.get(path) })
  const runtime = { capabilities: { require: key => backend.capabilities[key.id] } }
  const middleware = new DashboardMiddleware(backend.service).createMiddleware({}, {
    tenantId, organizationId, userId: options.userId ?? userId, xpertId: hostId, projectId, conversationId: randomUUID(), runtime
  })
  const invoke = (name, input) => middleware.tools.find(tool => tool.name === name).invoke(input)
  const { id, schema, bindings, ...input } = structuredClone(example)
  const preview = JSON.parse(await invoke('dashboard_preview_binding', { bindingJson: JSON.stringify(bindings[0]) }))
  input.previewIds = [preview.previewId]
  const { charts, tables, ...definition } = input
  const create = (extra = {}) => invoke('dashboard_create_html', { ...definition, path, ...extra })
  return { agent: { invoke, files }, backend, input, path, create }
}

test('quick build retries after four failed writes initialize one project Artifact, even after a file correction', async () => {
  const { agent, backend, path, create } = await projectCreation()
  backend.calls.failUpload = true
  for (let i = 0; i < 4; i++) {
    await assert.rejects(create(), /UPLOAD_FAILED/)
    assert.equal(backend.artifacts.size, 1)
    assert.equal(backend.drafts.size, 0)
    agent.files.set(path, Buffer.from(`<html><body>Correction ${i}</body></html>`))
  }
  const [reserved] = backend.artifacts.keys()
  backend.calls.failUpload = false
  const receipt = JSON.parse(await create()).dashboard
  assert.equal(receipt.artifactId, reserved)
  assert.equal(receipt.draftRevision, 1)
  assert.equal(backend.artifacts.size, 1)
  assert.equal(backend.drafts.size, 1)
})

test('concurrent initial saves coalesce without duplicating a draft or bumping its revision', async () => {
  const { backend, create } = await projectCreation()
  let release, started
  const gate = new Promise(resolve => { release = resolve })
  const writing = new Promise(resolve => { started = resolve })
  const storage = backend.capabilities['platform.artifact-content'], write = storage.write
  let writes = 0
  storage.write = async input => { writes++; started(); await gate; return write(input) }
  const first = create()
  await writing
  const second = create()
  await new Promise(resolve => setImmediate(resolve))
  release()
  const receipts = (await Promise.all([first, second])).map(text => JSON.parse(text).dashboard)
  assert.deepEqual(receipts[0], receipts[1])
  assert.equal(receipts[0].draftRevision, 1)
  assert.equal(writes, 1)
  assert.equal(backend.artifacts.size, 1)
})

test('a lost create response resolves from the matching persisted receipt without another write', async () => {
  const { agent, backend, input } = await projectCreation()
  const drafts = backend.capabilities['platform.artifact-drafts'], save = drafts.save
  let writes = 0
  drafts.save = async request => {
    const result = await save(request)
    if (++writes === 1) throw new Error('RESPONSE_LOST')
    return result
  }
  await assert.rejects(agent.invoke('dashboard_create', input), /RESPONSE_LOST/)
  const receipt = JSON.parse(await agent.invoke('dashboard_create', input)).dashboard
  assert.equal(receipt.artifactId, [...backend.artifacts.keys()][0])
  assert.equal(receipt.draftRevision, 1)
  assert.equal(backend.artifacts.size, 1)
  assert.equal(writes, 1)
})

test('a new conversation recovers the same unfinished project file after a corrected upload', async () => {
  const first = await projectCreation()
  const { backend } = first
  backend.calls.failUpload = true
  await assert.rejects(first.create(), /UPLOAD_FAILED/)
  const [reserved] = backend.artifacts.keys()
  backend.calls.failUpload = false
  const retry = await projectCreation(backend)
  retry.agent.files.set(retry.path, Buffer.from('<html><body>Corrected</body></html>'))
  const saved = JSON.parse(await retry.create()).dashboard
  assert.equal(saved.artifactId, reserved)
  assert.equal(saved.draftRevision, 1)
  assert.equal(backend.artifacts.size, 1)
  assert.equal(backend.drafts.size, 1)
})

test('a fresh conversation can confirm an exact save but cannot overwrite a saved dashboard', async () => {
  const { backend, create } = await projectCreation()
  const saved = JSON.parse(await create()).dashboard
  const retry = await projectCreation(backend)
  assert.deepEqual(JSON.parse(await retry.create()).dashboard, saved)
  const changed = await projectCreation(backend)
  changed.agent.files.set(changed.path, Buffer.from('<html><body>Changed</body></html>'))
  await assert.rejects(changed.create(), /DASHBOARD_DRAFT_CONFLICT/)
  assert.equal(backend.artifacts.size, 1)
  assert.equal(backend.drafts.get(saved.artifactId).revision, 1)
  const copy = JSON.parse(await retry.create({ creationIntent: 'copy' })).dashboard
  assert.notEqual(copy.artifactId, saved.artifactId)
  assert.equal(backend.artifacts.size, 2)
})

test('a fresh preview does not bypass revoked write access or reopen a deleted dashboard', async () => {
  const { backend, create } = await projectCreation()
  const saved = JSON.parse(await create()).dashboard
  const denied = await projectCreation(backend)
  backend.capabilities['platform.project.access'].assertEdit = async () => { throw new Error('EDIT_DENIED') }
  await assert.rejects(denied.create(), /EDIT_DENIED/)
  const retry = await projectCreation(backend)
  backend.artifacts.get(saved.artifactId).status = 'deleted'
  const artifacts = backend.capabilities['platform.artifacts']
  const find = artifacts.findArtifactBySource
  artifacts.findArtifactBySource = source => source.includeDeleted ? find(source) : null
  await assert.rejects(retry.create(), /DASHBOARD_ARCHIVED/)
  assert.equal(backend.artifacts.size, 1)
  assert.equal(backend.artifacts.get(saved.artifactId).status, 'deleted')
})

test('same-title files, other authors and other projects cannot take over an unfinished upload', async () => {
  const { backend, create } = await projectCreation()
  backend.calls.failUpload = true
  await assert.rejects(create(), /UPLOAD_FAILED/)
  const [reserved] = backend.artifacts.keys()
  backend.calls.failUpload = false
  for (const options of [{ path: 'dashboards/another.html' }, { userId: 'another' }, { projectId: 'another' }]) {
    const attempt = await projectCreation(backend, options)
    const saved = JSON.parse(await attempt.create()).dashboard
    assert.notEqual(saved.artifactId, reserved)
  }
  assert.equal(backend.artifacts.size, 4)
  assert.equal(backend.drafts.has(reserved), false)
})

test('explicit new intent isolates matching titles and paths across conversations and deduplicates retries', async () => {
  const first = await projectCreation()
  const saved = JSON.parse(await first.create()).dashboard
  const next = await projectCreation(first.backend)
  next.agent.files.set(next.path, Buffer.from('<html><body>Independent</body></html>'))
  const create = async () => JSON.parse(await next.create({ creationIntent: 'new' })).dashboard
  const draft = await create()
  assert.notEqual(draft.artifactId, saved.artifactId)
  assert.equal(draft.draftRevision, 1)
  assert.deepEqual(await create(), draft)
  assert.equal(first.backend.artifacts.size, 2)
  assert.equal(first.backend.drafts.get(saved.artifactId).revision, 1)
})
