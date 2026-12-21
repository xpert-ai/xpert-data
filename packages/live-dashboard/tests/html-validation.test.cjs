const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { HtmlDashboardValidation } = require('../dist/lib/html-validation.js')
const sdk = require('@xpert-ai/plugin-sdk')
const example = require('../examples/postgres-sales.json')
const context = { tenantId: 'tenant', organizationId: 'org', userId: 'owner' }
const manifest = { ...example, charts: [], tables: [], presentation: { type: 'html', html: '<html><body>Test</body></html>' } }
function setup(report) {
  const calls = [], removed = [], data = Buffer.from(JSON.stringify(report)); let content
  const files = { uploadBuffer: async input => { content = JSON.parse(input.buffer); return { filePath: 'private-input', workspacePath: '/workspace/private-input' } },
    readBuffer: async () => ({ buffer: data }), deleteFile: async ref => { if (removed.includes(ref.filePath)) throw Object.assign(new Error('File not found'), { code: 'ENOENT' }); removed.push(ref.filePath) } }
  const jobs = { getActionHealth: async () => ({ available: true }), cancel: async () => {}, run: async input => { calls.push(input); return { outputs: [{ path: 'report.json', reference: { filePath: 'private-report' }, sha256: createHash('sha256').update(data).digest('hex') }] } } }
  const records = new Map(), redis = { set: async (key, value) => records.set(key, value), get: async key => records.get(key), del: async (...keys) => keys.forEach(key => records.delete(key)) }
  const queue = { getRedis: async () => redis, getExecutionPoolHealth: async () => ({ available: true }), cancel: async () => {},
    enqueue: async input => { assert.deepEqual(Object.keys(input.payload), ['validationId']); assert.equal(input.executionPool, 'sandbox-browser'); await validation.handle({ data: input.payload }, input); return { jobId: input.jobId } },
    getJob: async () => ({ state: 'completed' }) }
  const validation = new HtmlDashboardValidation({ require: key => key === sdk.WorkspaceFilesRuntimeCapability ? files : jobs }, queue)
  return { validation, calls, removed, jobs, queue, content: () => content }
}
test('unavailable HTML infrastructure reports a nonretryable environment failure before uploading or rendering', async () => {
  for (const reason of ['ACTION_INVALID', 'ACTION_MISSING', 'RUNTIME_UNBOUND', 'PROFILE_UNHEALTHY', 'WORKER_UNAVAILABLE']) {
    const s = setup({})
    if (reason === 'WORKER_UNAVAILABLE') s.queue.getExecutionPoolHealth = async () => ({ available: false })
    else s.jobs.getActionHealth = async () => ({ available: false, reason })
    await assert.rejects(s.validation.validate(context, manifest, []), error => {
      const response = error.getResponse()
      assert.equal(response.code, 'DASHBOARD_HTML_VALIDATION_UNAVAILABLE')
      assert.equal(response.stage, 'runtime'); assert.equal(response.reason, reason); assert.equal(response.retryable, false)
      assert.match(error.message, /No dashboard was saved/)
      assert.match(error.message, /do not rewrite HTML or retry/)
      assert.match(error.message, /do not substitute a standard dashboard/)
      return true
    })
    assert.equal(s.content(), undefined); assert.equal(s.calls.length, 0)
  }
})
test('HTML validation uses isolated job with real datasets and removes temporary data', async () => {
  const s = setup({ ok: true, errors: [], requestedBindings: ['sales'], renderedTextLength: 100 })
  const dataset = { datasetId: manifest.bindings[0].output.datasetId, rows: [{ amount: 120 }] }
  const result = await s.validation.validate(context, manifest, [dataset])
  assert.equal(result.status, 'passed'); assert.equal(s.calls[0].action, 'live_dashboard.validate-html')
  assert.equal(s.calls[0].scope.userId, 'owner'); assert.equal(s.calls[0].files[0].reference.catalog, 'users')
  assert.deepEqual(s.content().datasets[manifest.bindings[0].id], dataset)
  assert.deepEqual(s.content().parameters[manifest.bindings[0].id], manifest.bindings[0].parameters)
  assert.deepEqual([...new Set(s.removed)], ['private-report', 'private-input'])
})
test('HTML runtime errors return actionable failure and clean up without saving', async () => {
  const s = setup({ ok: false, errors: ['DOCUMENT_BINDING_DENIED'], requestedBindings: [], renderedTextLength: 20 })
  await assert.rejects(s.validation.validate(context, manifest, []), /PREFLIGHT_FAILED.*BINDING_DENIED/)
  assert.deepEqual([...new Set(s.removed)], ['private-report', 'private-input'])
})
test('standard Data Analytics dashboards do not require Browser Runtime', async () => {
  const s = setup({}); assert.equal(await s.validation.validate(context, example, []), null); assert.equal(s.calls.length, 0)
})

test('preflight failure exposes binding identity differences in both the response and Error.message', async () => {
  const bindingIds = manifest.bindings.map(binding => binding.id)
  const s = setup({ ok: false, errors: [`DOCUMENT_INITIAL_BINDING_MISSING: ${bindingIds[0]}`],
    requestedBindings: ['new-probe', 'new-probe'], renderedTextLength: 20 })
  await assert.rejects(s.validation.validate(context, manifest, [{ datasetId: 'private', rows: [{ secret: 'private-row-marker' }] }]), error => {
    const response = error.getResponse()
    assert.equal(response.code, 'DASHBOARD_HTML_PREFLIGHT_FAILED')
    assert.deepEqual(response.bindingDiagnostics, { expectedBindingIds: bindingIds, requestedBindingIds: ['new-probe'],
      missingQueryBindingIds: bindingIds, unexpectedQueryBindingIds: ['new-probe'] })
    assert.ok(error.message.includes(JSON.stringify(response.bindingDiagnostics)))
    assert.match(error.message, /dashboard_preview_binding/)
    assert.match(error.message, /omitted components remain saved/)
    assert.match(error.message, /No dashboard was saved/)
    assert.ok(!JSON.stringify(response).includes('private-row-marker'))
    assert.ok(!JSON.stringify(response).includes('parameterPaths'))
    return true
  })
  assert.deepEqual([...new Set(s.removed)], ['private-report', 'private-input'])
})

test('a denied query before host observation does not invent an unexpected binding ID', async () => {
  const s = setup({ ok: false, errors: ['DOCUMENT_BINDING_DENIED'], requestedBindings: [], renderedTextLength: 0 })
  await assert.rejects(s.validation.validate(context, manifest, []), error => {
    assert.deepEqual(error.getResponse().bindingDiagnostics.unexpectedQueryBindingIds, [])
    assert.deepEqual(error.getResponse().bindingDiagnostics.missingQueryBindingIds, manifest.bindings.map(binding => binding.id))
    assert.match(error.message, /not a static list/)
    return true
  })
})

test('new HTML saves send the creation flag and target presentation repairs when the Binding calls match', async () => {
  const requestedBindings = manifest.bindings.map(b => b.id)
  for (const [failure, hint] of [
    ['DOCUMENT_DECIMAL_PRECISION', /per link/],
    ['DASHBOARD_DECIMAL_EXPECTED_STRING', /Intl.NumberFormat/],
    ['DOCUMENT_CHART_RESIZE', /border-box/],
    ['DOCUMENT_SANKEY_CONTROLS', /metric switch/],
    ['DOCUMENT_SANKEY_TOOLTIP_ID', /p\.data\.caption/],
    ['DOCUMENT_SANKEY_GRADIENT', /levels only for node colors/],
    ['DOCUMENT_USD_SIGN', /DashboardDecimal\.usd/]
  ]) {
    const s = setup({ ok: false, errors: [failure], requestedBindings, renderedTextLength: 10 })
    await assert.rejects(s.validation.validate(context, manifest, [], [], true), error => {
      assert.match(error.message, hint)
      assert.doesNotMatch(error.message, /dashboard_preview_binding/)
      return true
    })
    assert.equal(s.content().newDocument, true)
  }
})
