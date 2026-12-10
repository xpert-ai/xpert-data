const { test } = require('node:test')
const assert = require('node:assert/strict')
const { graph } = require('./library-v2-fixture.cjs')
const { templateParameters } = require('../dist/lib/library/template-parameters')
const { encodePackage, decodePackage, reference } = require('../dist/lib/library/archive.js')
const { LibraryExecutionResolution } = require('../dist/lib/library/execution-resolution.js')
const { buildExecutionPackage } = require('./library-execution-package.cjs')
test('template parameters reject unknown keys, invalid calendar dates and unsupported standard behavior', () => {
  const f = graph()
  f.template.content.parameters = [{ key: 'date', label: 'Date', type: 'date', defaultValue: '2024-02-29' }]
  assert.throws(() => templateParameters(f.template, {}), /STANDARD_PARAMETERS_UNSUPPORTED/)
  f.template.content.presentation = { type: 'html', documentAssetId: 'page' }
  assert.equal(templateParameters(f.template, {}).date, '2024-02-29')
  for (const parameters of [{ date: '2025-02-29' }, { date: 5 }, { other: 1 }]) {
    assert.throws(() => templateParameters(f.template, parameters), /PARAMETER_/)
  }
})
test('unknown plugin versions cannot be advertised as compatible', () => {
  const f = graph(), resolver = new LibraryExecutionResolution({}, { has: () => true })
  f.template.content.requirements.plugins = [{ name: '@xpert-ai/example', versionRange: '^1.0.0' }]
  assert.throws(() => resolver.checkRequirements([f.template]), /PLUGIN_REQUIREMENT_UNVERIFIED/)
})
test('execution fixture is a self-contained test graph without production template content', () => {
  const input = buildExecutionPackage(), bytes = encodePackage(input), roundtrip = decodePackage(bytes)
  assert.deepEqual(encodePackage(input), bytes)
  assert.equal(roundtrip.resources.length, 4); assert.equal(roundtrip.blobs.size, 2)
  const task = roundtrip.resources.find(item => item.kind === 'example-task')
  const dataset = roundtrip.resources.find(item => item.kind === 'public-dataset')
  assert.deepEqual(Object.keys(task.content.inputBindings[0].mapping).sort(), dataset.content.columns.map(column => column.key).sort())
  assert.ok(dataset.content.columns.every(column => column.role))
  assert.equal(JSON.parse(roundtrip.blobs.get(dataset.assets[0].sha256)).length, 3)
})
