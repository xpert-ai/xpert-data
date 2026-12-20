const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { DashboardViewProvider } = require('../dist/lib/view.provider')
const { dashboardViewDataSchema } = require('../dist/lib/dashboard-view.schema')
const example = require('../examples/postgres-sales.json')

test('resolved View mode agrees with explicit version and draft-revision selection', async () => {
  const f = require('./service-fixture.cjs').setup()
  const draft = await f.service.save(f.context, example, null)
  const published = await f.service.publish(f.context, draft.artifactId, 1, null)
  await f.service.update(f.context, draft.artifactId, 1, { title: 'New working draft' }, published.versionId)
  const view = new DashboardViewProvider(f.service, f.sharing, { current: async () => null })
  for (const [parameters, mode, title] of [
    [{ versionId: published.versionId }, 'published', example.title],
    [{ versionId: published.versionId, mode: 'draft' }, 'published', example.title],
    [{ versionId: published.versionId, draftRevision: 2, mode: 'published' }, 'draft', 'New working draft'],
    [{ mode: 'draft' }, 'draft', 'New working draft']
  ]) {
    const { meta } = await view.getViewData(f.context, 'live-dashboard', { selectionId: draft.artifactId, parameters })
    assert.equal(meta.mode, mode)
    assert.equal(meta.saved.manifest.title, title)
    assert.equal(meta.saved.draftRevision, mode === 'draft' ? 2 : undefined)
  }
  f.service.access = async () => ({ project: true, canEdit: false, canManage: false, canReadDraft: false, archived: false })
  await assert.rejects(view.getViewData(f.context, 'live-dashboard', {
    selectionId: draft.artifactId, parameters: { versionId: published.versionId, draftRevision: 2, mode: 'published' }
  }), /DASHBOARD_DRAFT_ACCESS_DENIED/)
})

for (const kind of ['data-source', 'definition', 'artifact']) {
  for (const isDraft of [true, false]) test(`viewer opens ${isDraft ? 'draft' : 'published'} dashboards with ${kind} sources`, async () => {
    const source = kind === 'data-source' ? { kind, dataSourceId: randomUUID() }
      : { kind, [kind === 'definition' ? 'definitionId' : 'artifactId']: randomUUID(), versionId: randomUUID() }
    const manifest = structuredClone(example)
    manifest.bindings[0].source = source
    const saved = { artifactId: randomUUID(), title: manifest.title, manifest, isDraft,
      ...(isDraft ? { versionId: null, draftRevision: 1 } : { versionId: randomUUID(), versionNumber: 1 }) }
    const sources = [{ source, name: 'Authorized source', providers: [{ id: manifest.bindings[0].providerId }] }]
    const view = new DashboardViewProvider({ access: async () => ({ project: false, canEdit: true, canManage: true, canReadDraft: true, archived: false }), listPage: async () => ({ items: [saved], page: 1, pageSize: 50, hasMore: false }), sources: async () => sources,
      openDocument: async () => saved, history: async () => isDraft ? [] : [saved] }, undefined, { current: async () => null })
    const response = await view.getViewData({ hostType: 'agent' }, 'live-dashboard', { parameters: { artifactId: saved.artifactId } })
    const parsed = dashboardViewDataSchema.parse(response).meta
    assert.deepEqual(parsed.sources[0], { source, name: 'Authorized source' })
    assert.equal(parsed.saved.artifactId, saved.artifactId)
    assert.equal(parsed.saved.isDraft, isDraft)
    assert.equal(parsed.saved.manifest.bindings[0].source.kind, kind)
    assert.equal(parsed.versions.length, isDraft ? 0 : 1)
  })
}

test('viewer rejects a definition source without its pinned version', () => {
  assert.equal(dashboardViewDataSchema.safeParse({ meta: { dashboards: [], sources: [
    { source: { kind: 'definition', definitionId: randomUUID() }, name: 'Missing version' }
  ] } }).success, false)
})

test('a direct selection outside the first page retains its deletion metadata without changing list pagination', async () => {
  const saved = { artifactId: randomUUID(), manifest: example, versionId: randomUUID(), isDraft: false }
  const selected = { artifactId: saved.artifactId, title: 'Current draft title', draftRevision: 7, canDelete: true }
  const view = new DashboardViewProvider({
    access: async () => ({ project: false, canEdit: true, canManage: true, canReadDraft: true, archived: false }),
    listPage: async () => ({ items: [], page: 1, pageSize: 50, hasMore: true }), sources: async () => [],
    selectedSummary: async (_context, id) => { assert.equal(id, saved.artifactId); return selected },
    openDocument: async () => saved, history: async () => [{ ...saved, current: true }]
  }, undefined, { current: async () => null })
  const result = dashboardViewDataSchema.parse(await view.getViewData({ hostType: 'agent' }, 'live-dashboard', {
    selectionId: saved.artifactId, parameters: { mode: 'published' }
  })).meta
  assert.deepEqual(result.selectedDashboard, selected)
  assert.deepEqual(result.dashboards, [])
  assert.equal(result.saved.draftRevision, undefined, 'deletion revision must not change the selected published definition')
  assert.equal(result.pagination.hasMore, true)
})

test('only Assistant Workbench hosts expose the dashboard, with paginated selection', () => {
  const view=new DashboardViewProvider({})
  for(const [hostType,slot] of [['agent','agent.workbench'],['agent','agent.workbench.fixed'],['agent','agent.workbench.main']]) {
    const manifest=view.getViewManifests({hostType},slot)[0]
    assert.equal(manifest.dataSource.querySchema.supportsPagination,true)
    assert.equal(manifest.dataSource.querySchema.defaultPageSize,50)
  }
  assert.equal(view.supports({hostType:'project'}),false)
  assert.deepEqual(view.getViewManifests({hostType:'project'},'detail.sections'),[])
})

test('a selected document starts independent reads together after access, without waiting on project metadata', async () => {
  const f = require('./service-fixture.cjs').setup()
  const { artifactId } = await f.service.save(f.context, example, null)
  let allow, release
  const permission = new Promise(resolve => { allow = resolve })
  const project = new Promise(resolve => { release = resolve })
  const reads = []
  f.service.access = () => permission
  f.calls.onSources = () => reads.push('catalog')
  for (const [capability, method, name] of [
    ['platform.artifacts', 'listArtifactVersions', 'history'],
    ['platform.artifact-drafts', 'get', 'draft'],
    ['platform.workspace.files', 'readBuffer', 'open']
  ]) {
    const original = f.capabilities[capability][method].bind(f.capabilities[capability])
    f.capabilities[capability][method] = (...args) => { reads.push(name); return original(...args) }
  }
  const provider = new DashboardViewProvider(f.service, undefined, { current: async () => { reads.push('project'); return project } })
  const loading = provider.getViewData(f.context, 'dashboard', { selectionId: artifactId, parameters: { mode: 'draft' } })
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(reads, [])
  allow({ canReadDraft: true, canEdit: true })
  await new Promise(resolve => setImmediate(resolve))
  release(null)
  assert.deepEqual(reads.sort(), ['catalog', 'draft', 'history', 'open', 'project'])
  const { meta } = await loading
  assert.equal(meta.saved.artifactId, artifactId)
  assert.equal(meta.selectedDashboard.artifactId, artifactId)
})

test('a denied draft never starts a document or catalog read', async () => {
  const f = require('./service-fixture.cjs').setup()
  f.service.access = async () => ({ canReadDraft: false, canEdit: false })
  f.calls.onSources = () => assert.fail('denied catalog read')
  f.capabilities['platform.artifacts'].getArtifact = () => assert.fail('denied artifact read')
  const provider = new DashboardViewProvider(f.service)
  await assert.rejects(provider.getViewData(f.context, 'dashboard', {
    selectionId: randomUUID(), parameters: { mode: 'draft' }
  }), /DASHBOARD_DRAFT_ACCESS_DENIED/)
})
