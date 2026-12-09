const { test } = require('node:test')
const assert = require('node:assert/strict')
const { AssetLibraryService } = require('../dist/lib/asset-library.service')
const { assetFilesQuerySchema, assetFolderInputSchema, assetFileInputSchema, assetLocationSchema } = require('../dist/lib/asset-library.schema')
const context = { hostType: 'agent', hostId: 'assistant', tenantId: 'tenant', organizationId: 'org', userId: 'user', runtimeScope: { projectId: 'project' } }
function fixture() {
  const calls = [], files = new Map()
  let entries = [], denied = false, archived = false
  const capability = {
    'platform.project.access': {
      assertAssistant: async input => { calls.push(['access', input]); if (denied) throw Error('DENIED'); return { archived } },
      assertEdit: async input => { calls.push(['edit', input]); if (denied) throw Error('DENIED') }
    },
    'platform.project.files': {
      list: async input => { calls.push(['list', input]); return entries },
      mkdir: async input => { calls.push(['mkdir', input]); return undefined },
      write: async input => { calls.push(['write', input]); if (files.has(input.path)) throw Error('CONFLICT'); files.set(input.path, input.buffer); return { sha256: 'hash' } }
    },
    'platform.content.resources': { catalog: { coverage: async () => [{ path: 'managed.json', recursive: false }, { path: 'owned', recursive: true }] } },
    'platform.workspace.files': { resolveFile: async input => { calls.push(['resolve', input]); return { name: input.filePath, size: 32 } } }
  }
  return { service: new AssetLibraryService({ require: key => capability[key.id] }), calls, files,
    entries: value => { entries = value }, deny: () => { denied = true }, archive: () => { archived = true } }
}
const entry = (path, kind = 'file') => ({ path, kind, size: 15, updatedAt: '2026-12-08T00:00:00Z' })
test('asset directory lists only direct ordinary children and preserves managed resource ownership', async () => {
  const f = fixture()
  f.entries([entry('report.csv'), entry('data', 'directory'), entry('data/nested.csv'), entry('.apps/secrets.json'), entry('managed.json'), entry('owned', 'directory'), entry('owned/file.txt'), entry('../outside.txt')])
  const page = await f.service.list(context, assetFilesQuerySchema.parse({}))
  assert.deepEqual(page.items.map(item => item.path), ['data', 'report.csv'])
  assert.equal(f.calls.find(call => call[0] === 'list')[1].depth, 1)
  assert.equal(f.calls[0][0], 'access')
  f.entries([entry('data/sales.csv'), entry('data/deeper/file.csv'), entry('datax/leak.csv'), entry('report.csv')])
  assert.deepEqual((await f.service.list(context, assetFilesQuerySchema.parse({ path: 'data' }))).items.map(item => item.name), ['sales.csv'])
})
test('asset paths reject traversal, hidden namespaces and caller-selected project scope', () => {
  for (const path of ['../outside', '/root', 'a/../../b', 'a//b', 'a\\b', '.apps/private', 'a/.secret', 'a\u0000b']) assert.equal(assetFileInputSchema.safeParse({ path }).success, false, path)
  assert.equal(assetFilesQuerySchema.safeParse({ projectId: 'another' }).success, false)
  assert.equal(assetFolderInputSchema.safeParse({ name: '../x' }).success, false)
  assert.deepEqual(assetLocationSchema.parse({ parameters: { assetPath: 'data', assetLayout: 'list' } }), { path: 'data', layout: 'list', section: 'assets', search: '' })
})
test('file upload is create-only and cannot replace an existing dataset file', async () => {
  const f = fixture(), file = { originalname: 'orders.csv', buffer: Buffer.from('original') }
  await f.service.upload(context, 'data', file)
  await assert.rejects(f.service.upload(context, 'data', { ...file, buffer: Buffer.from('replacement') }), /CONFLICT/)
  assert.equal(f.files.get('data/orders.csv').toString(), 'original')
  assert.equal(f.calls.find(call => call[0] === 'write')[1].expectedHash, null)
  assert.equal(f.calls.find(call => call[0] === 'write')[1].projectId, 'project')
})
test('read/open/write revalidate membership and Assistant binding; archived projects reject writes', async () => {
  const f = fixture()
  const file = await f.service.open(context, 'report.csv')
  assert.equal(file.reference.source, 'platform.workspace.files')
  assert.equal(file.reference.projectId, 'project')
  assert.equal(file.mimeType, 'text/csv')
  assert.equal(file.url, undefined)
  f.deny()
  await assert.rejects(f.service.open(context, 'report.csv'), /DENIED/)
  await assert.rejects(f.service.list(context, assetFilesQuerySchema.parse({})), /DENIED/)
  assert.equal(f.calls.filter(call => call[0] === 'resolve').length, 1)
  const archived = fixture(); archived.archive()
  await assert.rejects(archived.service.upload(context, '', { originalname: 'a.csv', buffer: Buffer.from('x') }), /ACCESS_DENIED/)
  assert.equal(archived.calls.some(call => call[0] === 'write'), false)
  await assert.rejects(f.service.list({ ...context, runtimeScope: undefined }, assetFilesQuerySchema.parse({})), /PROJECT_REQUIRED/)
})
test('file listing searches before paginating and keeps folders first', async () => {
  const f = fixture()
  f.entries(Array.from({ length: 55 }, (_, index) => entry(`sample-${String(index).padStart(2, '0')}.csv`)))
  const first = await f.service.list(context, assetFilesQuerySchema.parse({ search: 'sample' }))
  const second = await f.service.list(context, assetFilesQuerySchema.parse({ search: 'sample', page: 2 }))
  assert.equal(first.items.length, 48); assert.equal(first.hasMore, true)
  assert.equal(second.items.length, 7); assert.equal(second.hasMore, false)
  assert.equal(new Set([...first.items, ...second.items].map(item => item.path)).size, 55)
})
