const { test } = require('node:test')
const assert = require('node:assert/strict')
const { defineAgentTool } = require('@xpert-ai/plugin-sdk')
const { z } = require('zod/v3')

test('Agent tool display summaries are accepted and kept out of business input', async () => {
  const received = []
  const dashboardList = defineAgentTool(async input => {
    received.push(input)
    return JSON.stringify(input)
  }, { name: 'dashboard_list', description: 'List dashboards', schema: z.object({ page: z.number().int().positive().default(1) }).strict() })

  assert.deepEqual(JSON.parse(await dashboardList.invoke({})), { page: 1 })
  assert.deepEqual(JSON.parse(await dashboardList.invoke({ page: 2, changeSummary: '查看第 2 页看板' })), { page: 2 })
  assert.deepEqual(received, [{ page: 1 }, { page: 2 }])
  await assert.rejects(dashboardList.invoke({ page: 2, changeSummary: 'x'.repeat(241) }), /did not match expected schema/)
})

test('Live Dashboard dashboard_list accepts the display summary and keeps it out of listPage', async () => {
  const calls = []
  const { DashboardMiddleware } = require('../dist/lib/middleware.js')
  const middleware = new DashboardMiddleware({
    listPage: async (scope, page, limit) => {
      calls.push({ scope, page, limit })
      return { items: [], page, hasMore: false }
    }
  }).createMiddleware({}, {
    projectId: 'project', xpertId: 'assistant', tenantId: 'tenant', organizationId: 'org', userId: 'viewer',
    runtime: { capabilities: { require: () => ({}) } }
  })
  const result = JSON.parse(await middleware.tools.find(tool => tool.name === 'dashboard_list').invoke({ page: 1, changeSummary: '查看已保存看板' }))
  assert.deepEqual(result, { dashboards: [], page: 1, hasMore: false })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].page, 1)
  assert.equal(calls[0].limit, 50)
})
