const { test } = require('node:test')
const assert = require('node:assert/strict')
const { permissions } = require('../index.cjs')
const { ProjectAccessRuntimeCapability, ArtifactDraftsRuntimeCapability, ContentResourcesRuntimeCapability,
  ActorTokenRuntimeCapability, ConnectorRuntimeCapability } = require('@xpert-ai/plugin-sdk')

const runtime = permissions.filter(p => p.type === 'runtime')
const find = key => runtime.find(p => p.capability === key.id)

test('Dashboard declares project and discovery limits once for the plugin', () => {
  assert.equal(find(ProjectAccessRuntimeCapability).assistantProjects, true)
  assert.ok(find(ProjectAccessRuntimeCapability).operations.includes('listReadable'))
  const discovery = find(ContentResourcesRuntimeCapability)
  assert.equal(discovery.resourceType, 'xpert.live-dashboard')
  assert.equal(discovery.assistantProjects, true)
  assert.ok(discovery.operations.includes('discovery.list'))
  const draft = find(ArtifactDraftsRuntimeCapability)
  assert.ok(draft.operations.includes('save') && draft.operations.includes('publish'))
})

test('Dashboard requests no duplicate capabilities, broad credentials or raw factories', () => {
  assert.equal(new Set(runtime.map(p => p.capability)).size, runtime.length)
  assert.equal(find(ActorTokenRuntimeCapability), undefined)
  assert.equal(find(ConnectorRuntimeCapability), undefined)
  for (const { capability, operations } of runtime) {
    assert.ok(capability && operations.length)
    assert.equal(capability.endsWith('.factory'), false)
    assert.equal(new Set(operations).size, operations.length)
  }
})
