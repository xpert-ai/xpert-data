const { test } = require('node:test')
const assert = require('node:assert/strict')
const { DashboardViewProvider, DOCUMENT_VIEW_KEY } = require('../dist/lib/view.provider')
const { DashboardLibraryViewProvider } = require('../dist/lib/library-view.provider')

const context = { hostType: 'agent', hostId: 'author', capabilities: { features: ['live_dashboard'] } }
const dashboards = new DashboardViewProvider()
const library = new DashboardLibraryViewProvider()

test('only the personal collection uses the legacy picker, including on fresh deep links', async () => {
  const { DASHBOARD_PROJECT_TYPE, dashboardApp } = require('../dist/lib/project')
  const { PLUGIN_NAME } = require('../dist/lib/dashboard.service')
  const personal = { ...context, runtimeScope: { projectId: null } }
  const studio = { ...personal, application: { pluginName: PLUGIN_NAME, appName: dashboardApp.name } }
  const project = { ...context, runtimeScope: { projectId: 'project' } }
  for (const scope of [personal, studio, project]) {
    const [collection, document] = dashboards.getViewManifests(scope, 'agent.workbench.fixed')
    assert.deepEqual(collection.workbench.projectType, scope === personal ? undefined : DASHBOARD_PROJECT_TYPE)
    assert.equal(collection.dataSource.cache.enabled, false)
    const entry = await dashboards.getRemoteComponentEntry(scope, collection.key)
    assert.equal(entry.html.includes('window.__DASHBOARD_PAGE__="personal"'), scope === personal)
    const page = await dashboards.getRemoteComponentEntry(scope, document.key)
    assert.ok(page.html.includes('window.__DASHBOARD_SINGLE__=true'))
  }
})

test('authoring navigation uses Explore examples as its only automatic entry', async () => {
  for (const slot of ['agent.workbench', 'agent.workbench.fixed', 'agent.workbench.main']) {
    const views = [...dashboards.getViewManifests(context, slot), ...library.getViewManifests(context, slot)]
    const menu = views.filter(view => view.workbench.menu.enabled).sort((a, b) => a.order - b.order)
    assert.deepEqual(menu.map(view => view.key), ['explore', 'live-dashboard', 'templates', 'data'])
    assert.deepEqual(views.filter(view => view.workbench.openMode === 'auto').map(view => view.key), ['explore'])
    assert.ok(!views.some(view => view.key === 'quick-start'))
    assert.equal(views.find(view => view.key === DOCUMENT_VIEW_KEY).workbench.menu.enabled, false)
  }
  assert.throws(() => dashboards.getRemoteComponentEntry(context, 'quick-start'), /DASHBOARD_VIEW_UNSUPPORTED/)
})

test('unrelated Project Assistants retain document capabilities without app navigation', () => {
  const other = { ...context, capabilities: { features: [] }, runtimeScope: { projectId: 'project' } }
  const views = [...dashboards.getViewManifests(other, 'agent.workbench'), ...library.getViewManifests(other, 'agent.workbench')]
  assert.ok(views.some(view => view.key === DOCUMENT_VIEW_KEY))
  assert.ok(!views.some(view => view.key === 'quick-start'))
  assert.ok(views.every(view => view.workbench.menu.enabled === false && view.workbench.openMode === 'on-demand'))
})
