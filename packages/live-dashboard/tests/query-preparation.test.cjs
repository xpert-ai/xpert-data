const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { DashboardMiddleware } = require('../dist/lib/middleware')
const { parameterColumnAliases } = require('../dist/lib/binding-parameters')
const context = { projectId: 'project', xpertId: 'assistant', tenantId: 'tenant', organizationId: 'org', userId: 'viewer' }

function fixture() {
  const source = { kind: 'definition', definitionId: randomUUID(), versionId: randomUUID() }
  // Deliberately not file.table: no Provider-specific grammar belongs in the middleware.
  const providerId = 'test.future-provider'
  const binding = { source, providerId, id: 'chart', operation: 'query', contractVersion: 1, payload: { custom: true },
    parameters: [{ controlId: 'region', name: 'param', type: 'string', required: false, defaultValue: null }],
    output: { datasetId: 'chart', grain: ['region'], fields: [
      { id: 'region', sourceField: 'region', logicalType: 'string', role: 'dimension', label: 'Region', nullable: false }
    ] } }
  const calls = [], state = { result: { status: 'ready', binding }, truncated: false, ignore: false }
  const service = {
    async discover(scope, input) {
      assert.equal(scope.runtimeScope.projectId, 'project')
      const prepare = input.request.prepareQuery
      if (prepare) assert.deepEqual(prepare, { version: 1, intent: { custom: true } })
      const queryPreparation = prepare ? { version: 1, result: state.result } : { version: 1, tool: 'dashboard_prepare_query' }
      return { queryContract: { operation: 'query', contractVersion: 1, payloadSchema: { type: 'object' }, instructions: 'example' },
        items: [{ id: 'events', kind: 'dataset', metadata: { queryPreparation } }] }
    },
    async preview(_, input) {
      calls.push(input.controls)
      if (state.revoked) throw Error('REVOKED')
      const rows = [{ region: 'West' }, { region: 'East' }]
      return { rows: rows.filter(row => !input.controls.region || state.ignore || row.region === input.controls.region), completeness: { truncated: state.truncated, scope: 'full_query_result' } }
    }
  }
  const middleware = new DashboardMiddleware(service).createMiddleware({}, context)
  const invoke = async (name, args) => JSON.parse(await middleware.tools.find(t => t.name === name).invoke(args))
  const discover = () => invoke('dashboard_discover', { source, providerId })
  const prepare = (overrides = {}) => invoke('dashboard_prepare_query', { source, providerId, datasetId: 'events', intentJson: '{"custom":true}', ...overrides })
  return { invoke, discover, prepare, binding, calls, state }
}

test('an advertised Provider controls its own grammar, real previews verify choices and issue one reusable receipt', async () => {
  const { discover, prepare, calls, invoke, binding } = fixture()
  assert.equal((await prepare()).status, 'unsupported')
  await discover()
  const result = await prepare()
  assert.deepEqual(calls, [{ region: null }, { region: 'West' }])
  assert.equal(result.readyForHtml, true)
  assert.equal(result.status, 'ready')
  let delivered
  const attach = new Function('live', 'renderRows', result.htmlSubscription.code)
  attach({ subscribe(id, listener) {
    assert.equal(id, binding.id)
    listener({ rows: result.rows, completeness: result.completeness })
  } }, (...args) => { delivered = args })
  assert.deepEqual(delivered, [result.rows, result.completeness])
  assert.deepEqual(result.checkedControls, ['region'])
  assert.deepEqual(result.optionsSources, [{ bindingId: 'chart', controlId: 'region', fieldId: 'region' }])
  assert.deepEqual(result.controls, [{ controlId: 'region', defaultValue: null, label: 'Region', type: 'string' }])
  assert.deepEqual(JSON.parse(result.bindingJson), binding)
  const custom = await invoke('dashboard_preview_binding', { bindingJson: JSON.stringify(binding) })
  assert.equal(custom.previewId, result.previewId)
  assert.equal(custom.validation.status, 'filter_tests_complete')
})

test('a preparation cannot switch source version or cross run boundaries, and unknown capabilities still allow custom queries', async () => {
  const { discover, prepare, binding, state, calls } = fixture()
  await discover()
  assert.equal((await prepare({ source: { ...binding.source, versionId: randomUUID() } })).status, 'unsupported')
  assert.equal((await prepare({ datasetId: 'other' })).status, 'unsupported')
  state.result = { status: 'ready', binding: { ...binding, source: { ...binding.source, versionId: randomUUID() } } }
  await assert.rejects(prepare(), /PREPARATION_BINDING_MISMATCH/)
  state.result = { status: 'needs_input', diagnostics: ['missing'] }
  assert.deepEqual(await prepare(), state.result)
  state.result = { status: 'invalid', diagnostics: ['unknown'] }
  assert.deepEqual(await prepare(), state.result)
  assert.deepEqual(calls, [])
  const next = fixture()
  assert.equal((await next.prepare({ source: binding.source })).status, 'unsupported')
  const custom = await next.invoke('dashboard_preview_binding', { bindingJson: JSON.stringify(next.binding) })
  assert.ok(custom.previewId)
})

test('a truncated or ineffective selector cannot become verified and revocation reaches the caller', async () => {
  const { discover, prepare, state, calls } = fixture()
  await discover()
  state.truncated = true
  const truncated = await prepare()
  assert.equal(truncated.status, 'incomplete')
  assert.equal(truncated.readyForHtml, false)
  assert.deepEqual(truncated.checkedControls, [])
  assert.equal(calls.length, 1)
  state.truncated = false
  state.ignore = true
  await assert.rejects(prepare(), /DASHBOARD_FILTER_TEST_FAILED/)
  state.revoked = true
  await assert.rejects(prepare(), /REVOKED/)
})

test('nullable custom aggregate without a selector field is not proof of dropdown readiness', async () => {
  const { binding, invoke } = fixture()
  binding.output.fields[0].role = 'identifier'
  const preview = await invoke('dashboard_preview_binding', { bindingJson: JSON.stringify(binding) })
  assert.equal(preview.validation.status, 'options_source_required')
  assert.deepEqual(preview.validation.missingOptions, ['region'])
  const test = await invoke('dashboard_test_filter', { previewId: preview.previewId, controls: { region: null },
    expectations: [{ fieldId: 'region', oneOf: ['East','West'] }] })
  assert.equal(test.passed, true)
  assert.equal(test.selectorEvidence, 'no_selector_verified')
  assert.deepEqual(test.checkedControls, [])
})

test('multiple columns sharing one named parameter do not silently alias to the last column', () => {
  const filter = column => ({ column, value: { type: 'parameter', name: 'shared' } })
  assert.equal(parameterColumnAliases([filter('a'), filter('b')]).has('shared'), false)
  assert.equal(parameterColumnAliases([filter('a'), filter('a')]).get('shared'), 'a')
})

test('Actions with a shared ID route preparation to the exact discovered cube and opaque context', async () => {
  const { queryPreparation } = require('../dist/lib/query-preparation')
  const { binding } = fixture()
  const { providerId, source } = binding
  const preparation = queryPreparation()
  const observe = (datasetId, resourceId) => preparation.observe({ providerId, source, request: {} }, {
    items: [{ kind: 'dataset', id: 'shared.action', metadata: { queryPreparation: {
      tool: 'dashboard_prepare_query', version: 1, datasetId, context: { resourceId }
    } } }]
  })
  observe('model::orders', 'A')
  observe('model::costs', 'B')
  const requests = []
  const tool = preparation.createTool(async ({ request }) => {
    requests.push(request)
    return { items: [{ kind: 'dataset', id: request.datasetId, metadata: { queryPreparation: {
      version: 1, result: { status: 'needs_input', diagnostics: ['measures'] }
    } } }] }
  }, () => assert.fail('no preview'))
  const run = async datasetId => JSON.parse(await tool.invoke({ source, providerId, datasetId, intentJson: '{"id":"orders"}' }))
  assert.equal((await run('shared.action')).status, 'unsupported')
  assert.equal((await run('model::orders')).status, 'needs_input')
  assert.equal((await run('model::costs')).status, 'needs_input')
  assert.deepEqual(requests.map(r => r.prepareQuery.context.resourceId), ['A', 'B'])
  observe('model::orders', 'C')
  assert.equal((await run('model::orders')).status, 'unsupported')
  assert.equal(requests.length, 2)
})

test('a single cube collection supplies scoped arguments, including when the model serializes the source once', async () => {
  const { queryPreparation } = require('../dist/lib/query-preparation')
  const { binding } = fixture()
  const { source, providerId } = binding
  const input = { source, providerId, request: {} }
  const preparation = queryPreparation()
  const datasetId = 'model::orders'
  const context = { resourceId: 'r' }
  const result = { items: [{ kind: 'collection', id: 'r', metadata: { queryPreparation: {
    tool: 'dashboard_prepare_query', version: 1, datasetId, context
  } } }] }
  preparation.observe(input, result)
  const { prepareArguments } = preparation.guidance(input, result)
  assert.deepEqual(prepareArguments, { source, providerId, datasetId })
  const tool = preparation.createTool(async request => {
    assert.deepEqual(request.source, source)
    assert.deepEqual(request.request.prepareQuery.context, context)
    return { queryContract: binding, items: [{ id: datasetId, kind: 'dataset', metadata: {
      queryPreparation: { version: 1, result: { status: 'ready', binding } }
    } }] }
  }, async () => 'verified')
  const run = source => tool.invoke({ ...prepareArguments, source, intentJson: '{"id":"chart"}' })
  assert.equal(await run(JSON.stringify(source)), 'verified')
  await assert.rejects(run(JSON.stringify({ ...source, actor: 'other' })))
  await assert.rejects(run(JSON.stringify(JSON.stringify(source))))
  assert.equal(JSON.parse(await run({ ...source, versionId: randomUUID() })).status, 'unsupported')
})

test('two range parameters for the same column keep independent controls on a custom preview', () => {
  const { agentBindingSchema, fromAgentBinding } = require('../dist/lib/agent.schema')
  const { resolveAnalyticsParameters } = require('@xpert-ai/plugin-sdk/analytics')
  const { binding: { source, output } } = fixture()
  const names = ['lower', 'upper']
  const filters = names.map((name, i) => ({
    column: 'amount', operator: i ? 'lte' : 'gte', value: { type: 'parameter', name }, skipWhenNull: true
  }))
  const input = agentBindingSchema.parse({
    source, providerId: 'file.table', output,
    payloadJson: JSON.stringify({ filters }),
    parameters: names.map(name => ({ name, type: 'string', required: false, defaultValue: null }))
  })
  const binding = fromAgentBinding(input, { operation: 'query', contractVersion: 1 })
  assert.deepEqual(binding.parameters.map(p => p.controlId), names)
  const range = { lower: '0.10', upper: '0.20' }
  assert.deepEqual(resolveAnalyticsParameters(binding, range), range)
})

test('a dataset with undeclared lower and upper bounds retains both inputs after save and reopen', async () => {
  const { fixture: datasetFixture } = require('./dataset-fixture.cjs')
  const { datasetSaveSchema } = require('../dist/lib/dataset.schema')
  const f = datasetFixture()
  const names = ['lower', 'upper']
  const controls = { lower: '0.10', upper: '0.20' }
  const filters = names.map((name, i) => ({
    column: 'amount', operator: i ? 'lte' : 'gte', value: { type: 'parameter', name }, skipWhenNull: true
  }))
  const binding = { ...f.definition.binding, providerId: 'file.table', payload: { filters }, parameters: [] }
  const input = datasetSaveSchema.parse({ definition: { ...f.definition, binding, controls }, expectedRevision: 0 })
  const saved = await f.library.save(f.context, input)
  const { definition } = await f.library.open(f.context, saved.artifactId)
  assert.deepEqual(definition.controls, controls)
  assert.deepEqual(definition.binding.parameters.map(p => [p.name, p.controlId, p.defaultValue]),
    [['lower', 'lower', '0.10'], ['upper', 'upper', '0.20']])
})
