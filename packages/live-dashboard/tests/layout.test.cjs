const { test } = require('node:test')
const assert = require('node:assert/strict')
const { dashboardSchema } = require('../dist/lib/dashboard.schema.js')
const { encodeDashboardArchive, decodeDashboardArchive } = require('../dist/lib/dashboard-archive.js')
const { toDataAnalyticsPayload } = require('../dist/lib/renderer.js')
const { setup } = require('./service-fixture.cjs')
const example = require('../examples/postgres-sales.json')

const sales = { id: 'sales', x: 0, y: 0, w: 8, h: 6 }
const details = { id: 'details', x: 8, y: 0, w: 4, h: 6 }
const layout = [sales, details]

test('layout uses chart and table IDs and rejects unknown, duplicate, overlapping or unbounded rectangles', () => {
  for (const valid of [undefined, [], [details], layout]) {
    assert.deepEqual(dashboardSchema.parse({ ...example, layout: valid }).layout, valid)
  }
  for (const invalid of [
    [sales, { ...details, id: 'sales' }], [sales, { ...details, x: 7 }],
    ...[{ id: 'chart.sales' }, { x: -1 }, { x: 5 }, { y: 1995 }, { y: 0.2 }, { h: 2 }, { h: 41 },
      { w: 1 }, { w: 12.1 }, { static: true }].map(patch => [{ ...sales, ...patch }])
  ]) assert.equal(dashboardSchema.safeParse({ ...example, layout: invalid }).success, false, JSON.stringify(invalid))
  const html = { ...example, presentation: { type: 'html', html: '<html><body>Test</body></html>' }, charts: [], tables: [] }
  assert.ok(dashboardSchema.safeParse(html).success)
  assert.equal(dashboardSchema.safeParse({ ...html, layout: [] }).success, false)
})

test('layout survives archives and only available view geometry enters the v1 snapshot', () => {
  const manifest = { ...example, layout }
  assert.deepEqual(decodeDashboardArchive(encodeDashboardArchive(manifest, [])).manifest.layout, layout)
  const dataset = { datasetId: 'sales', fields: [], rows: [], completeness: { truncated: false } }
  const previous = toDataAnalyticsPayload(example, [dataset])
  assert.equal('layout' in previous.manifest, false)
  const placed = toDataAnalyticsPayload(manifest, [dataset])
  assert.deepEqual(placed.manifest, { ...previous.manifest, layout })
  assert.deepEqual(placed.snapshot.datasets, previous.snapshot.datasets)
  const partial = toDataAnalyticsPayload({ ...manifest, tables: [{ ...example.tables[0], datasetId: 'missing' }] }, [dataset])
  assert.deepEqual(partial.manifest.layout, [sales])
  assert.deepEqual(partial.manifest.tables, [])
})

test('layout updates are revision checked and leave the published dashboard intact', async () => {
  const { service, context } = setup()
  const { artifactId } = await service.save(context, example, null)
  const { versionId } = await service.publish(context, artifactId, 1, null)
  await service.update(context, artifactId, 1, { layout }, versionId)
  await assert.rejects(service.update(context, artifactId, 1, { layout: [] }, versionId), /DASHBOARD_DRAFT_CONFLICT/)
  const draft = await service.open(context, artifactId)
  assert.deepEqual(draft.manifest.layout, layout)
  assert.equal((await service.open(context, artifactId, versionId)).manifest.layout, undefined)
  await service.update(context, artifactId, 2, { charts: [], tables: [], presentation: { type: 'html', html: '<html><body>HTML</body></html>' } }, versionId)
  assert.equal((await service.open(context, artifactId)).manifest.layout, undefined)
})

test('only layout changes on the current draft skip business queries and filter probes', async () => {
  const { service, context, calls } = setup()
  const { artifactId } = await service.save(context, example, null)
  assert.ok(calls.queries.length > 1)
  calls.queries.length = 0
  const next = await service.save(context, { ...example, layout }, null, 1)
  assert.equal(next.draftRevision, 2)
  assert.equal(calls.queries.length, 0)
  await assert.rejects(service.save(context, example, null, 1), /DASHBOARD_DRAFT_CONFLICT/)
  await assert.rejects(service.update(context, artifactId, 2, { layout: [{ ...sales, x: 11 }] }, null), /exceeds/)
  await service.update(context, artifactId, 2, { layout: [] }, null)
  assert.equal(calls.queries.length, 0)
  calls.denied = true
  for (const changes of [
    { layout: [] }, // unchanged resubmission
    { layout, title: 'Renamed' },
    { layout, bindings: [{ ...example.bindings[0], payload: { ...example.bindings[0].payload, other: true } }] },
    { layout, controls: [{ ...example.controls[0], label: 'New filter label' }] },
    { layout, charts: [{ ...example.charts[0], type: 'line' }] }
  ]) {
    const before = calls.queries.length
    await assert.rejects(service.update(context, artifactId, 3, changes, null))
    assert.ok(calls.queries.length > before, JSON.stringify(changes))
  }
  await assert.rejects(service.publish(context, artifactId, 3, null), /REVOKED/)
  assert.equal((await service.open(context, artifactId)).draftRevision, 3)
})
