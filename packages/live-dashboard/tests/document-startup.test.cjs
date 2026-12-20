const { test } = require('node:test')
const assert = require('node:assert/strict')
const { DashboardViewProvider, DOCUMENT_VIEW_KEY } = require('../dist/lib/view.provider')
const { dashboardRemoteEntry } = require('../dist/lib/remote-entry')
const { setup } = require('./service-fixture.cjs')
const example = require('../examples/postgres-sales.json')

test('document and presentation entries exclude catalog previews but retain the standard renderer', async () => {
  const { html: library } = await dashboardRemoteEntry(false, 'templates')
  const { html: asset } = await dashboardRemoteEntry()
  const cover = library.match(/data:image\/png;base64,[A-Za-z0-9+/]{400,}/)?.[0]
  assert.ok(cover)
  assert.equal(asset.includes(cover), false)
  for (const args of [[false, undefined, true], [true]]) {
    const { html } = await dashboardRemoteEntry(...args)
    assert.equal(html.includes(cover), false)
    assert.match(html, /window\.__ANALYTICS_RENDERER_HTML__=".{1000}/)
    assert.ok(Buffer.byteLength(html) < Buffer.byteLength(library) / 2)
  }
})

test('document summary, history and bytes share one authorized metadata read per request', async () => {
  const f = setup()
  const draft = await f.service.save(f.context, example, null)
  const provider = new DashboardViewProvider(f.service, f.sharing, { current: async () => null })
  const counts = {}
  for (const [object, key] of [[f.service, 'access'], [f.capabilities['platform.artifacts'], 'getArtifact'],
    [f.capabilities['platform.artifacts'], 'listArtifactVersions'], [f.capabilities['platform.artifact-drafts'], 'get'],
    [f.capabilities['platform.artifact-drafts'], 'list'], [f.capabilities['platform.workspace.files'], 'readBuffer']]) {
    const original = object[key].bind(object)
    object[key] = (...args) => { counts[key] = (counts[key] ?? 0) + 1; return original(...args) }
  }
  const read = parameters => provider.getViewData(f.context, DOCUMENT_VIEW_KEY, { selectionId: draft.artifactId, parameters })
  for (let n = 1; n <= 2; n++) {
    const { meta } = await read({ draftRevision: 1 })
    assert.equal(meta.saved.draftRevision, meta.selectedDashboard.draftRevision)
    assert.equal(meta.saved.manifest.title, example.title)
    assert.deepEqual(counts, { access: n, getArtifact: n, listArtifactVersions: n, get: n, readBuffer: n })
  }
  await assert.rejects(read({ draftRevision: 2 }), /DASHBOARD_DRAFT_CONFLICT/)
  const unpublished = await read({ mode: 'published' })
  assert.equal(unpublished.meta.notice, 'not_published')
  assert.equal(unpublished.meta.saved, undefined)
  assert.equal(counts.readBuffer, 2)
})

test('a published document retains its exact version while its summary can reflect an editable draft', async () => {
  const f = setup()
  const { artifactId } = await f.service.save(f.context, example, null)
  const { versionId } = await f.service.publish(f.context, artifactId, 1, null)
  await f.service.update(f.context, artifactId, 1, { title: 'Later draft' }, versionId)
  const provider = new DashboardViewProvider(f.service, f.sharing, { current: async () => null })
  const read = parameters => provider.getViewData(f.context, DOCUMENT_VIEW_KEY, { selectionId: artifactId, parameters })
  const { meta } = await read({ versionId })
  assert.equal(meta.saved.versionId, versionId)
  assert.equal(meta.saved.manifest.title, example.title)
  assert.equal(meta.selectedDashboard.title, 'Later draft')
  assert.equal(meta.versions[0].current, true)
  assert.equal((await read({ versionId, draftRevision: 2 })).meta.saved.manifest.title, 'Later draft')
  f.service.access = async () => ({ canReadDraft: false, canEdit: false, canManage: false })
  f.calls.onSources = () => assert.fail('member must not read the editor catalog')
  const member = (await read({})).meta
  assert.equal(member.saved.versionId, versionId)
  assert.equal(member.selectedDashboard.draftRevision, undefined)
  assert.deepEqual(member.sources, [])
  await assert.rejects(read({ draftRevision: 2 }), /DASHBOARD_DRAFT_ACCESS_DENIED/)
})
