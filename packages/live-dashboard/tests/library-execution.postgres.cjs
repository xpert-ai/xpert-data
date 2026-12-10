require('reflect-metadata')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { DataSource } = require('typeorm')
const { entities } = require('./library-v2-fixture.cjs')
const { executionFixture } = require('./library-execution-fixture.cjs')
const { encodePackage } = require('../dist/lib/library/archive.js')
const { DashboardMiddleware } = require('../dist/lib/middleware.js')
const url = process.env.LIVE_DASHBOARD_LIBRARY_TEST_DATABASE_URL
test('V2 template execution with PostgreSQL and real Dashboard save services', { skip: !url }, async t => {
  const schema = `execution_test_${randomUUID().replaceAll('-', '')}`
  const db = new DataSource({ type: 'postgres', url, schema, entities: entities.LIBRARY_V2_ENTITIES, synchronize: false, extra: { options: `-c search_path=${schema},public` } })
  await db.initialize(); await db.query(`CREATE SCHEMA "${schema}"`); await db.synchronize()
  t.after(async () => { await db.query(`DROP SCHEMA "${schema}" CASCADE`); await db.destroy() })

  await t.test('legacy packages now provide reference files without creating a draft', async () => {
    const f = await executionFixture(db), requestId = randomUUID()
    const draft = await f.tasks.prepare(f.context, f.task.releaseId, requestId)
    assert.deepEqual(await f.tasks.prepare(f.context, f.task.releaseId, requestId), draft)
    assert.match(draft.text, /dashboard_create_html/); assert.deepEqual(draft.skillNames, ['live-dashboard'])
    const file = draft.workspaceFiles.find(item => item.name === 'reference.html')
    assert.ok(f.runtime.state.files.get(file.path).length)
    assert.equal(f.host.artifacts.size, 0); assert.equal(f.jobs.size, 0)
    await assert.rejects(f.tasks.prepare({ ...f.context, readonly: true }, f.task.releaseId, requestId), /ACCESS_DENIED/)
  })
  await t.test('execution capabilities fail explicitly when requirements cannot be verified', async () => {
    const f = await executionFixture(db)
    assert.equal((await f.resolution.availability(f.context, f.task.releaseId)).canPrepareTask, true)
    delete f.runtime.capabilities['platform.analytics']
    const result = await f.resolution.availability(f.context, f.task.releaseId)
    assert.equal(result.canPrepareTask, false); assert.deepEqual(result.reasons, ['LIBRARY_RUNTIME_CAPABILITY_REQUIRED'])
  })
})
