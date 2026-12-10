const { test } = require('node:test')
const assert = require('node:assert/strict')
const { dataViewFixture } = require('./data-view-fixture.cjs')

test('the data view hands the Agent the selected dataset revision for authoring', async () => {
  const f = dataViewFixture()
  const dataset = await f.library.save(f.context, { definition: f.definition, expectedRevision: 0 })
  const actions = f.provider.getViewManifests(f.context, 'agent.workbench')[0].actions
  assert.ok(actions.some(action => action.key === 'data-use-dataset'))
  assert.ok(!actions.some(action => action.key === 'template-create'))
  const result = await f.provider.executeViewAction(f.context, 'data', 'data-use-dataset', { input: { artifactId: dataset.artifactId } })
  const selection = JSON.parse(result.data.text)
  assert.equal(selection.artifactId, dataset.artifactId)
  assert.equal(selection.revision, dataset.revision)
  assert.deepEqual(selection.binding, f.definition.binding)
  assert.deepEqual(result.data.skillNames, ['live-dashboard'])
})
