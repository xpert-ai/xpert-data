const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { parseResourceCard, resourceCardId } = require('@xpert-ai/plugin-sdk')
const { dashboardResourceCard, emitDashboardCard } = require('../dist/lib/resource-card')
const { dashboardNavigationSchema, DASHBOARD_DOCUMENT_VIEW_KEY } = require('../dist/lib/dashboard-navigation')
const { DashboardService } = require('../dist/lib/dashboard.service')
const { DashboardViewProvider } = require('../dist/lib/view.provider')
const scope = { hostType: 'agent', hostId: randomUUID(), tenantId: 't', organizationId: 'o', userId: 'u', slots: [] }
const artifactId = randomUUID()
const draft = { artifactId, title: 'Sales dashboard', state: 'draft', revision: 3 }
const navigation = { viewKey: DASHBOARD_DOCUMENT_VIEW_KEY, selectionId: artifactId,
  parameters: { contentId: randomUUID(), contentProvider: 'live-dashboard.content', contentTitle: draft.title, contentEditor: 'live-dashboard.editor' } }
const service = { documentNavigation: async () => navigation }

test('resource cards are compact snapshots with stable identity and typed navigation, not page/data payloads', () => {
  const card = dashboardResourceCard(scope, draft, navigation)
  assert.deepEqual(parseResourceCard(card), card)
  assert.equal(resourceCardId(card), resourceCardId(dashboardResourceCard(scope, { ...draft, revision: 4, title: 'Renamed' }, navigation)))
  assert.deepEqual(card.open, { target: 'workbench.view', viewKey: DASHBOARD_DOCUMENT_VIEW_KEY, selectionId: artifactId, parameters: { ...navigation.parameters, mode: 'draft' } })
  assert.equal(card.resource.artifactId, artifactId)
  assert.equal(card.description, 'Dashboard · Draft r3')
  const versionId = randomUUID()
  const history = dashboardResourceCard({ ...scope, runtimeScope: { projectId: randomUUID() } }, { artifactId, title: draft.title, state: 'published', versionNumber: 2, versionId }, navigation)
  assert.deepEqual(history.open, { target: 'workbench.view', viewKey: DASHBOARD_DOCUMENT_VIEW_KEY, selectionId: artifactId, parameters: { ...navigation.parameters, versionId } })
})

test('cards require the resolved document and catalog identity, with no collection fallback', () => {
  for (const invalid of [{ ...navigation, viewKey: 'live-dashboard__live-dashboard' },
    { ...navigation, selectionId: randomUUID() }, { ...navigation, parameters: {} }])
    assert.throws(() => dashboardResourceCard(scope, draft, invalid), /DOCUMENT_NAVIGATION_INVALID/)
})

test('document resolution uses the current actor, Project and Assistant through the platform capability', async () => {
  const calls = [], projectId = randomUUID()
  const resolver = new DashboardService({ require(capability) {
    assert.equal(capability.id, 'platform.content.editors')
    return { async resolve(input) { calls.push(input); return navigation } }
  } })
  assert.equal(await resolver.documentNavigation({ ...scope, runtimeScope: { projectId } }, artifactId), navigation)
  assert.deepEqual(calls, [{ actor: { tenantId: 't', organizationId: 'o', userId: 'u' }, projectId, assistantId: scope.hostId,
    source: { providerKey: 'live-dashboard.content', resourceId: artifactId } }])
  await assert.rejects(resolver.documentNavigation(scope, artifactId), /PROJECT_REQUIRED/)
  assert.equal(calls.length, 1)
})

test('card delivery failure does not undo or fail a successful operation', async (t) => {
  t.mock.method(require('@xpert-ai/plugin-sdk'), 'emitResourceCard', async () => { throw Error('offline') })
  assert.deepEqual(await emitDashboardCard(scope, draft, undefined, service), { status: 'unavailable' })
})

test('failed content authorization emits no fallback card', async (t) => {
  const emit = t.mock.method(require('@xpert-ai/plugin-sdk'), 'emitResourceCard', async () => {})
  assert.deepEqual(await emitDashboardCard(scope, draft, undefined, { documentNavigation: async () => { throw Error('ACCESS_DENIED') } }), { status: 'unavailable' })
  assert.equal(emit.mock.callCount(), 0)
})

test('view navigation uses exact selection, rejects conflicting/malformed/version-only targets and keeps authorization in service', async () => {
  const versionId = randomUUID(), calls = []
  const provider = new DashboardViewProvider({
    selectedSummary: async () => ({ artifactId }),
    access: async () => ({ project: false, canEdit: true, canManage: true, canReadDraft: true, archived: false }), listPage: async () => ({ items: [], page: 1, pageSize: 50, hasMore: false }), sources: async () => [], history: async () => [],
    openDocument: async (...args) => { calls.push(args); throw Error('DASHBOARD_ACCESS_DENIED') }
  }, undefined, { current: async () => null })
  assert.deepEqual(dashboardNavigationSchema.parse({ selectionId: artifactId, page: 1, parameters: { versionId } }), { artifactId, versionId, page: 1 })
  for (const query of [{ selectionId: 'wrong' }, { parameters: { versionId } }, { selectionId: artifactId, parameters: { artifactId: randomUUID() } }, { selectionId: artifactId, parameters: { sql: 'SELECT 1' } }]) {
    assert.equal(dashboardNavigationSchema.safeParse(query).success, false)
    await assert.rejects(provider.getViewData(scope, 'live-dashboard', query))
  }
  assert.equal(calls.length, 0)
  await assert.rejects(provider.getViewData(scope, 'live-dashboard', { selectionId: artifactId, parameters: { versionId } }), /ACCESS_DENIED/)
  assert.deepEqual(calls, [[scope, artifactId, versionId, undefined, 'published']])
  assert.equal(provider.getViewManifests(scope, 'agent.workbench')[0].dataSource.querySchema.supportsSelection, true)
})
