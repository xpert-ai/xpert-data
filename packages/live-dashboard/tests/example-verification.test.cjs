const { test } = require('node:test')
const assert = require('node:assert/strict')
const { verifySavedExample } = require('../dist/lib/example-verification')
const { createEditingTools } = require('../dist/lib/editing')
const { setup } = require('./service-fixture.cjs')
const fixture = require('../examples/postgres-sales.json')
const saved = () => ({ artifactId: 'saved-artifact', draftRevision: 1, isDraft: true, manifest: {
  ...structuredClone(fixture), example: { id: 'regional-sales', version: 1 },
  controls: [{ controlId: 'region', type: 'string' }]
} })
const values = { East: 12000, North: 9000, South: 11000, West: 18000 }
function dataset(bindingId, region) {
  const rows = Object.entries(values).filter(([key]) => !region || key === region).map(([region, amount]) => ({ region, amount }))
  return { rows, completeness: { truncated: false, returnedRows: rows.length, scope: 'full_query_result', totalAccuracy: 'exact' },
    provenance: { executionId: 'real-query', bindingId } }
}

test('Agent edits preserve example provenance and can explicitly clear it on the same saved draft', async () => {
  const backend = setup(), example = { id: 'regional-sales', version: 1 }
  const first = await backend.service.save(backend.context, { ...structuredClone(fixture), example }, null)
  const tools = createEditingTools(backend.service, backend.context, {}, () => {
    throw Error('No binding change requested')
  }, () => {})
  const invoke = async (name, input) => JSON.parse(await tools.find(tool => tool.name === name).invoke(input))
  const opened = await invoke('dashboard_open', { artifactId: first.artifactId })
  const renamed = await invoke('dashboard_update', { editId: first.artifactId, title: 'Renamed demo',
    expectedRevision: opened.expectedRevision, expectedCurrentVersionId: opened.expectedCurrentVersionId })
  assert.deepEqual((await backend.service.open(backend.context, first.artifactId)).manifest.example, example)
  const cleared = await invoke('dashboard_update', { editId: first.artifactId, title: 'Business dashboard', example: null,
    expectedRevision: renamed.dashboard.draftRevision, expectedCurrentVersionId: null })
  const saved = await backend.service.open(backend.context, first.artifactId)
  assert.equal(cleared.dashboard.artifactId, first.artifactId)
  assert.equal(saved.manifest.example, null)
  assert.equal(saved.draftRevision, first.draftRevision + 2)
  assert.deepEqual(saved.manifest.bindings, fixture.bindings)
  assert.equal(backend.versions.length, 0, 'edits remain unpublished drafts')
  await assert.rejects(invoke('dashboard_update', { editId: first.artifactId, title: saved.manifest.title,
    expectedRevision: renamed.dashboard.draftRevision, expectedCurrentVersionId: null, example }), /DRAFT_CONFLICT/)
  await assert.rejects(invoke('dashboard_update', { editId: first.artifactId, title: saved.manifest.title,
    expectedRevision: saved.draftRevision, expectedCurrentVersionId: null, example: { id: 'unknown', version: 1 } }))
  assert.equal((await backend.service.open(backend.context, first.artifactId)).draftRevision, saved.draftRevision)
  await assert.rejects(verifySavedExample(saved, async () => { throw Error('must not read') },
    async () => { throw Error('must not query') }, () => {}), /DEFINITION_MISMATCH/)
})

test('verifies live queries and reopens the exact saved revision without creating or publishing', async () => {
  const target = saved(), calls = [], steps = []
  const receipt = await verifySavedExample(target, async () => { calls.push('read'); return target },
    async (id, { region }) => { calls.push(region); return dataset(id, region) }, step => steps.push(step))
  assert.deepEqual(calls, ['read', null, 'East', 'West', 'West', 'read'])
  assert.deepEqual(steps, ['all', 'east', 'west', 'refresh', 'reopen'])
  assert.equal(receipt.artifactId, target.artifactId)
  assert.equal(receipt.draftRevision, 1)
})

test('HTML regional examples verify real query results and reopen the exact draft', async () => {
  const target = saved()
  target.manifest.example.version = 2
  target.manifest.presentation = { type: 'html', html: '<h1>区域销售</h1>' }
  target.manifest.charts = []; target.manifest.tables = []
  const receipt = await verifySavedExample(target, async () => target,
    async (id, { region }) => dataset(id, region), () => {})
  assert.equal(receipt.artifactId, target.artifactId)
})

test('recipe identity alone is insufficient, and incomplete or incorrect results never pass', async () => {
  for (const mutate of [data => { data.completeness.truncated = true }, data => { data.rows[0].amount += 1 },
    data => { data.completeness.scope = 'sample' }, data => { data.provenance.bindingId = 'other' },
    data => { data.rows = data.rows.map(() => data.rows[0]) }]) {
    const target = saved(), steps = []
    await assert.rejects(verifySavedExample(target, async () => target, async (id, { region }) => {
      const result = dataset(id, region); mutate(result); return result
    }, step => steps.push(step)), /RESULT_MISMATCH/)
    assert.deepEqual(steps, [])
  }
})

test('accepts exact Analytics int64 strings without coercing malformed or imprecise values', async () => {
  const target = saved()
  const query = async (id, { region }) => {
    const result = dataset(id, region)
    result.rows = result.rows.map(row => ({ ...row, amount: String(row.amount) }))
    return result
  }
  await verifySavedExample(target, async () => target, query, () => {})
  for (const amount of ['12000.1', '12000abc', '1.2e4', null, true]) {
    await assert.rejects(verifySavedExample(target, async () => target, async (id, controls) => {
      const result = await query(id, controls); result.rows[0].amount = amount; return result
    }, () => {}), /RESULT_MISMATCH/)
  }
})

test('a concurrent draft edit or lost access prevents completion', async () => {
  const target = saved(), steps = []
  let reads = 0
  await assert.rejects(verifySavedExample(target, async () => ++reads === 1 ? target : { ...target, draftRevision: 2 },
    async (id, { region }) => dataset(id, region), step => steps.push(step)), /DRAFT_CHANGED/)
  assert.ok(!steps.includes('reopen'))
  await assert.rejects(verifySavedExample(target, async () => { throw Error('ACCESS_DENIED') },
    async () => { throw Error('must not query') }, () => {}), /ACCESS_DENIED/)
})

test('ordinary dashboards and published examples are not silently treated as the guided example', async () => {
  for (const target of [{ ...saved(), isDraft: false }, { ...saved(), manifest: fixture },
    { ...saved(), manifest: { ...saved().manifest, example: { id: 'regional-sales', version: 99 } } }]) {
    await assert.rejects(verifySavedExample(target, async () => { throw Error('must not read') },
      async () => { throw Error('must not query') }, () => {}), /DEFINITION_MISMATCH/)
  }
})

test('editing a template-created draft preserves its immutable origin without submitting it as a change', async () => {
  const backend = setup()
  const templateOrigin = { schema: 'xpert.library.instance', version: 1,
    template: { logicalId: '11111111-1111-4111-8111-111111111111', version: '1.0.0', sha256: 'a'.repeat(64) }, inputs: [], parameters: {} }
  const first = await backend.service.save(backend.context, { ...structuredClone(fixture), templateOrigin }, null)
  const tools = createEditingTools(backend.service, backend.context, {}, () => { throw Error('Bindings must remain unchanged') }, () => {})
  const update = tools.find(tool => tool.name === 'dashboard_update')
  const args = { editId: first.artifactId, title: 'Template with component', expectedRevision: first.draftRevision, expectedCurrentVersionId: null }
  const result = JSON.parse(await update.invoke({ ...args, templateOrigin: { ...templateOrigin, parameters: { altered: true } } })), saved = await backend.service.open(backend.context, first.artifactId)
  assert.equal(result.dashboard.artifactId, first.artifactId)
  assert.equal(saved.draftRevision, first.draftRevision + 1)
  assert.deepEqual(saved.manifest.templateOrigin, templateOrigin)
  assert.deepEqual(saved.manifest.bindings, fixture.bindings)
  assert.equal(backend.versions.length, 0)
})
