const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const sdk = require('@xpert-ai/plugin-sdk')
const { DashboardThumbnailService } = require('../dist/lib/thumbnail.service.js')
const { thumbnailInputSchema } = require('../dist/lib/thumbnail.schema.js')
const example = require('../examples/postgres-sales.json')
const input = { artifactId: '22222222-2222-4222-8222-222222222222', draftRevision: 1 }
const context = { tenantId: 'tenant', organizationId: 'org', userId: 'owner', hostType: 'agent', hostId: 'assistant', slots: [], runtimeScope: { projectId: 'project', conversationId: 'one' } }
function setup() {
  const records = new Map(), queued = [], removed = [], rendered = [], uploads = [], queries = []
  const bytes = Buffer.from([255,216,1,2,255,217])
  const manifest = { ...example, charts: [], tables: [], presentation: { type: 'html', html: '<html><body>Sales</body></html>' } }
  const dashboards = { openDocument: async () => ({ manifest, contentHash: 'hash', dependencies: [] }), authorizeProject: async () => {} }
  const files = { uploadBuffer: async args => { uploads.push(JSON.parse(args.buffer)); return { filePath: 'input', workspacePath: '/workspace/input' } },
    readBuffer: async () => ({ buffer: bytes }), deleteFile: async ref => { removed.push(ref.filePath) } }
  const jobs = { getActionHealth: async () => ({ available: true }), run: async args => { rendered.push(args); return { outputs: [{ path: 'preview.jpg', reference: { filePath: 'image' }, sha256: createHash('sha256').update(bytes).digest('hex') }] } } }
  const analytics = { query: async (actor, request) => { queries.push(actor); return { datasetId: request.binding.output.datasetId, rows: [{ amount: 120 }], fields: [], completeness: { truncated: false } } } }
  const queue = { getRedis: async () => ({ get: async k => records.get(k), set: async (k,v,...args) => { if(args.includes('NX') && records.has(k))return null;records.set(k,v);return 'OK' } }),
    getExecutionPoolHealth: async () => ({ available: true }), enqueue: async args => { queued.push(args); return { jobId: args.jobId } } }
  const service = new DashboardThumbnailService({ require: key => key === sdk.WorkspaceFilesRuntimeCapability ? files : key === sdk.AnalyticsRuntimeCapability ? analytics : jobs }, queue, dashboards)
  const handle = async (index = 0, owner = queued[index]) => service.handle({ id: queued[index].jobId, data: queued[index].payload }, owner)
  return { service, records, queued, removed, rendered, uploads, queries, dashboards, jobs, analytics, handle }
}
test('thumbnail requests require exactly one pinned document version', () => {
  assert.equal(thumbnailInputSchema.safeParse({ artifactId: input.artifactId }).success, false)
  assert.equal(thumbnailInputSchema.safeParse({ ...input, versionId: input.artifactId }).success, false)
  assert.equal(thumbnailInputSchema.safeParse(input).success, true)
})
test('actor/version cache deduplicates conversations and uses a bounded isolated action with temporary data', async () => {
  const s = setup()
  assert.equal((await s.service.request(context, input)).status, 'pending')
  await s.service.request({ ...context, runtimeScope: { ...context.runtimeScope, conversationId: 'two' } }, input)
  assert.equal(s.queued.length, 1)
  assert.deepEqual(Object.keys(s.queued[0].payload), ['thumbnailId'])
  assert.equal(s.queued[0].executionPool, 'sandbox-browser')
  await s.handle()
  const ready = await s.service.request(context, input)
  assert.equal(ready.status, 'ready'); assert.match(ready.image, /^data:image\/jpeg;base64,/)
  assert.equal(s.rendered[0].action, 'live_dashboard.thumbnail'); assert.equal(s.rendered[0].files[0].reference.catalog, 'users')
  assert.deepEqual(s.uploads[0].datasets[example.bindings[0].id].rows, [{ amount: 120 }])
  assert.deepEqual(s.removed.sort(), ['image','input'])
  await s.service.request({ ...context, userId: 'other' }, input)
  await s.service.request(context, { ...input, draftRevision: 2 })
  assert.equal(s.queued.length, 3)
})
test('cached pixels never bypass document or data authorization', async () => {
  const s = setup(); await s.service.request(context, input); await s.handle()
  s.analytics.query = async () => { throw Error('data denied') }
  await assert.rejects(s.service.request(context, input), /data denied/)
  s.dashboards.openDocument = async () => { throw Error('document denied') }
  await assert.rejects(s.service.request(context, input), /document denied/)
})
test('jobs reject a different actor and a changed document, and runtime absence does no work', async () => {
  const s = setup(); await s.service.request(context, input)
  await assert.rejects(s.handle(0, { ...s.queued[0], userId: 'other' }), /DENIED/)
  s.dashboards.openDocument = async () => ({ contentHash: 'changed' })
  await s.handle(); assert.equal(s.rendered.length, 0)
  assert.equal(JSON.parse([...s.records.values()][0]).result.status, 'unavailable')
  const absent = setup(); absent.jobs.getActionHealth = async () => ({ available: false })
  assert.equal((await absent.service.request(context, input)).status, 'unavailable'); assert.equal(absent.queued.length, 0)
})
test('render failure removes temporary input and returns unavailable without breaking the library', async () => {
  const s = setup(); await s.service.request(context, input)
  s.jobs.run = async () => { throw Error('runtime failed') }
  await s.handle(); assert.equal((await s.service.request(context, input)).status, 'unavailable')
  assert.deepEqual(s.removed, ['input'])
})
