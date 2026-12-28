const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { DashboardViewProvider } = require('../dist/lib/view.provider.js')
const { DashboardLibraryViewProvider } = require('../dist/lib/library-view.provider.js')
const context = { tenantId: 'tenant', organizationId: 'org', userId: 'visitor', hostType: 'agent',
  hostState: { restricted: true, publicProjectId: randomUUID() } }
const slot = 'agent.workbench'
const denied = err => err.getStatus() === 403

test('public project views have no member commands, actions, file access or dataset discovery', async () => {
  const home = new DashboardViewProvider()
  const library = new DashboardLibraryViewProvider()
  const views = [home, library].flatMap(provider => provider.getViewManifests(context, slot))
  assert.deepEqual(views.map(v => v.key), ['explore', 'templates'])
  for (const view of views) {
    assert.equal(view.access.publicVisitor, 'allow')
    assert.equal(view.icon?.type, 'svg')
    assert.equal(view.icon?.value, view.workbench?.menu?.icon?.value)
    assert.deepEqual(view.actions.map(action => action.key), ['resource-directory'])
    assert.equal(view.actions[0].access.publicVisitor, 'allow')
    assert.equal(view.actions[0].requiredHostAccess, 'read')
    for (const name of ['fileAccess', 'clientCommands']) assert.equal(view[name], undefined)
  }
  assert.throws(() => home.getRemoteComponentEntry(context, 'live-dashboard'), denied)
  assert.throws(() => library.getRemoteComponentEntry(context, 'data'), denied)
  await assert.rejects(home.getViewData(context, 'live-dashboard', {}), denied)
  for (const key of ['explore', 'templates']) {
    const { meta } = await library.getViewData(context, key, {})
    assert.deepEqual(meta.sources, [])
    assert.deepEqual(meta.datasets, [])
    assert.equal(meta.canEdit, false)
  }
  await assert.rejects(home.getViewData(context, 'dashboard', {}), denied)
  await assert.rejects(home.getViewData(context, 'live-dashboard', { selectionId: randomUUID() }), denied)
  await assert.rejects(library.getViewData(context, 'data', {}), denied)
  await assert.rejects(library.getViewData(context, 'templates', { parameters: { page: 1 } }), denied)
  library.directory = { list: async () => ({ page: 1, pageSize: 12, total: 1, items: [{ id: 'analysis-template-growth-attribution', kind: 'analysis-template', title: 'Growth', description: 'Built-in', categories: [], state: 'released', releaseId: randomUUID(), version: '1.0.0', builtinKey: 'analysis-template-growth-attribution', features: [], requirements: [] }] }) }
  const directory = await library.executeViewAction(context, 'templates', 'resource-directory', { input: { kind: 'analysis-template', audience: 'catalog', page: 1, pageSize: 12, locale: 'en' } })
  assert.equal(directory.data.items.length, 1)
  assert.equal(directory.data.items[0].title, 'Growth')
  assert.equal(directory.data.items[0].releaseId, null)
  assert.equal(directory.data.items[0].version, null)
  await assert.rejects(library.executeViewAction(context, 'templates', 'resource-directory', { input: { kind: 'analysis-template', audience: 'mine' } }), denied)
  await assert.rejects(home.executeViewAction(context, 'live-dashboard', 'query-binding', {}), denied)
  await assert.rejects(library.executeViewAction(context, 'explore', 'discover', {}), denied)
  for (const invalid of [{ organizationId: null }, { hostState: { restricted: true } }, { runtimeScope: {} }])
    assert.throws(() => library.getViewManifests({ ...context, ...invalid }, slot), denied)
})

test('ordinary agent sessions keep the dashboard editor and data library', () => {
  const member = { ...context, hostState: {} }
  const home = new DashboardViewProvider().getViewManifests(member, slot)
  const library = new DashboardLibraryViewProvider().getViewManifests(member, slot)
  assert.deepEqual(home.map(v => v.key), ['live-dashboard', 'dashboard'])
  assert.ok(home[0].actions.some(action => action.key === 'save'))
  assert.ok(library.some(v => v.key === 'data'))
  assert.ok(library.every(v => v.access?.publicVisitor !== 'allow'))
})
