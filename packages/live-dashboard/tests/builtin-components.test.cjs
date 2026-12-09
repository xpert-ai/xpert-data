const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  { readFileSync } = require('node:fs'),
  { randomUUID } = require('node:crypto')
const entries = require('../src/lib/library/catalog-blueprints.json').filter(
  (x) => x.kind === 'component'
)
const { decodePackage, reference } = require('../dist/lib/library/archive'),
  { resourceV2Schema } = require('../dist/lib/library/resource-contract')
const {
  LibraryBuiltinComponentsService
} = require('../dist/lib/library/builtin-components.service')
const pack = (key) =>
  decodePackage(
    readFileSync(`${__dirname}/../dist/builtin-components/${key}.zip`)
  )
test('statistics preserve zeros, exclude missing observations, conserve totals and reject invalid flow', async () => {
  const m = await import('../scripts/components/model.mjs')
  assert.equal(m.numeric(null), null)
  assert.equal(m.numeric(' '), null)
  assert.equal(m.numeric(false), null)
  assert.equal(m.numeric('0'), 0)
  const bins = m.histogram([null, '', 0, 1, 2, 3, 4], 2)
  assert.deepEqual(
    bins.map((b) => b.count),
    [2, 3]
  )
  assert.equal(m.histogram([7, 7, 7], 8)[0].count, 3)
  assert.deepEqual(m.distribution([1, 2, 3, 4, 100]).box, [1, 2, 3, 4, 4])
  assert.deepEqual(m.distribution([1, 2, 3, 4, 100]).outliers, [100])
  const p = m.percentMatrix(
    [
      { x: 'a', s: 'one', v: 25 },
      { x: 'a', s: 'two', v: 75 },
      { x: 'b', s: 'one', v: 0 }
    ],
    'x',
    's',
    'v'
  )
  assert.deepEqual(p.values, [
    [25, null],
    [75, null]
  ])
  assert.deepEqual(p.totals, [100, 0])
  assert.throws(
    () => m.percentMatrix([{ x: 'a', s: 'one', v: -1 }], 'x', 's', 'v'),
    /non-negative/
  )
  const w = m.waterfall(
    [
      { name: 'down', value: -150 },
      { name: 'up', value: 70 }
    ],
    100
  )
  assert.deepEqual(
    w.map((x) => [x.from, x.to]),
    [
      [0, 100],
      [100, -50],
      [-50, 20],
      [0, 20]
    ]
  )
  assert.throws(
    () =>
      m.validateFlow([
        { source: 'a', target: 'b', value: 1 },
        { source: 'b', target: 'a', value: 1 }
      ]),
    /acyclic/
  )
  const { csv } = await import('../scripts/components/ui.mjs')
  assert.equal(
    csv([{ label: '=HYPERLINK("bad")' }], [{ key: 'label', label: 'Name' }]),
    '"Name"\r\n"\'=HYPERLINK(""bad"")"'
  )
})
test('37 components have unique stable identities, actual covers and complete versioned source assets', () => {
  assert.equal(entries.length, 37)
  const kinds = new Set()
  for (const entry of entries) {
    const archive = pack(entry.key),
      doc = archive.resources[0]
    assert.equal(doc.logicalId, entry.logicalId)
    assert.equal(doc.kind, 'component')
    assert.equal(doc.content.renderer, 'live-dashboard.html')
    assert.deepEqual(archive.roots, [reference(doc)])
    kinds.add(doc.content.componentKey)
    for (const id of Object.values(doc.content.files))
      assert.ok(
        archive.blobs.get(doc.assets.find((a) => a.id === id).sha256)?.length
      )
    const cover = doc.assets.find((a) => a.id === 'cover')
    assert.ok(
      archive.blobs
        .get(cover.sha256)
        .equals(
          readFileSync(
            `${__dirname}/../assets/library/catalog/${entry.key}.png`
          )
        )
    )
    const script = archive.blobs
      .get(doc.assets.find((a) => a.id === 'script').sha256)
      .toString()
    assert.doesNotMatch(
      script,
      /fetch\(|XMLHttpRequest|localStorage|fixtures|合成演示数据/
    )
    assert.equal(
      resourceV2Schema.safeParse({
        ...doc,
        content: {
          ...doc.content,
          files: { ...doc.content.files, script: 'missing' }
        }
      }).success,
      false
    )
  }
  assert.equal(kinds.size, 37)
  const legacy = {
    ...pack(entries[0].key).resources[0],
    content: {
      renderer: 'bar',
      rendererVersion: 1,
      title: 'Existing component',
      fields: []
    }
  }
  assert.equal(resourceV2Schema.safeParse(legacy).success, true)
})
test('component preparation copies authorized source files with exact provenance and rechecks access', async () => {
  const archive = pack(entries[0].key),
    document = archive.resources[0],
    writes = [],
    releaseId = randomUUID(),
    requestId = randomUUID()
  let allowed = true,
    checks = 0
  const catalog = {
    async actor() {
      checks++
      if (!allowed) throw Error('DENIED')
      return {}
    },
    async resolve() {
      if (!allowed) throw Error('DENIED')
      return { document }
    },
    async exportPackage() {
      return archive
    }
  }
  const svc = new LibraryBuiltinComponentsService(
    catalog,
    {},
    {
      require() {
        return {
          async writeRuntimeBuffer(input) {
            writes.push(input)
            return { workspacePath: input.folder + '/' + input.fileName }
          }
        }
      }
    }
  )
  const result = await svc.prepare(
    {
      hostType: 'project',
      hostId: 'project',
      projectId: 'project',
      workspaceId: 'workspace'
    },
    { releaseId, requestId }
  )
  assert.equal(writes.length, 5)
  assert.equal(checks, 2)
  assert.equal(result.workspaceFiles.length, 5)
  const recipe = JSON.parse(writes[0].buffer)
  assert.deepEqual(recipe.component, reference(document))
  assert.equal(recipe.releaseId, releaseId)
  assert.ok(
    writes.every((w) =>
      w.folder.startsWith('dashboards/library-components/' + requestId + '/')
    )
  )
  assert.ok(
    writes
      .find((w) => w.fileName === 'component.js')
      .buffer.equals(
        archive.blobs.get(document.assets.find((a) => a.id === 'script').sha256)
      )
  )
  allowed = false
  await assert.rejects(
    () => svc.prepare({}, { releaseId, requestId }),
    /DENIED/
  )
  assert.equal(writes.length, 5)
})
