const { test } = require('node:test')
const assert = require('node:assert/strict')
const { TextEncoder, TextDecoder } = require('node:util')
const { readFileSync } = require('node:fs')
const { createRequire } = require('node:module')
const { JSDOM, VirtualConsole } = createRequire(require.resolve('jest-environment-jsdom'))('jsdom')
const bundle = readFileSync(require.resolve('../dist/remote/app.js'), 'utf8')

async function until(predicate) {
  for (let i = 0; i < 100; i++) { if (predicate()) return; await new Promise(resolve => setTimeout(resolve, 10)) }
  assert.ok(predicate(), 'production library did not settle')
}
async function fixture(t, scope = { projectId: 'project-a', conversationId: null }, hold = false, options = {}) {
  const errors = [], calls = [], pending = [], vc = new VirtualConsole()
  vc.on('jsdomError', error => errors.push(error.message))
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://view.test', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc })
  t.after(() => { dom.window.close(); assert.deepEqual(errors, []) })
  const w = dom.window
  w.TextEncoder = TextEncoder
  w.TextDecoder = TextDecoder
  w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  w.HTMLElement.prototype.scrollIntoView = function () {}
  w.__DASHBOARD_PAGE__ = options.page ?? 'data'
  let revision = 1, query = { parameters: options.parameters ?? {} }, holding = hold
  let holdingDirectory = options.holdDirectory, holdingPreparation = false, holdingDetail = options.holdDetail
  const directoryPending = [], preparationPending = [], detailPending = []
  const empty = { meta: { canEdit: true, sources: [], datasets: [], page: 1, hasMore: false } }
  const send = message => w.dispatchEvent(new w.MessageEvent('message', { source: host, data: {
    channel: 'xpertai.remote_component', protocolVersion: 1, instanceId: 'library-context', scopeRevision: revision, ...message
  } }))
  const init = () => send({ type: 'init', locale: 'en-US', runtimeScope: scope, initialQuery: query, theme: { mode: 'light' } })
  const host = { postMessage(message) {
    calls.push(message)
    if (message.type === 'ready') queueMicrotask(init)
    if (message.type === 'requestData') {
      const respond = (data = empty) => send({ type: 'data', scopeRevision: message.scopeRevision, requestId: message.requestId, data })
      if (holding) pending.push(respond)
      else queueMicrotask(respond)
    }
    if (message.type === 'executeAction' && message.actionKey === 'data-connections')
      queueMicrotask(() => send({ type: 'actionResult', requestId: message.requestId, data: { success: true, data: [] } }))
    const actionResult = data => send({ type: 'actionResult', scopeRevision: message.scopeRevision, requestId: message.requestId, data: { success: true, data } })
    if (message.type === 'executeAction' && message.actionKey === 'resource-directory') {
      const respond = (title = `Example page ${message.input.page}`) => actionResult({ page: message.input.page, pageSize: 12, total: 25, items: [{
        id: 'example', kind: message.input.kind, title, description: 'Synthetic example', categories: [], state: 'released', releaseId: options.published ? '5f2d4746-590a-4823-9c8f-575bbfe93d3e' : null, version: '1.0.0', builtinKey: 'example', features: [], requirements: []
      }] })
      if (holdingDirectory) directoryPending.push(respond)
      else queueMicrotask(respond)
    }
    if (message.type === 'executeAction' && message.actionKey.startsWith('resource-prepare-')) {
      const respond = () => actionResult({ text: 'Prepared example', workspaceFiles: [], skillNames: [] })
      if (holdingPreparation) preparationPending.push(respond)
      else queueMicrotask(respond)
    }
    if (message.type === 'executeAction' && message.actionKey === 'resource-open') {
      const respond = () => actionResult({ document: require('./library-v2-fixture.cjs').graph().task,
        capabilities: { canExport: false, canPublish: false, canWithdraw: false, reasons: [] },
        execution: { canPrepareTemplate: true, canPrepareTask: true, reasons: [] } })
      if (holdingDetail) detailPending.push(respond)
      else queueMicrotask(respond)
    }
    if (message.type === 'invokeClientCommand') {
      queueMicrotask(() => send({ type: 'clientCommandResult', scopeRevision: message.scopeRevision, requestId: message.requestId, data: { success: true } }))
      if (message.commandKey === 'workbench.navigation.open') { query = { parameters: message.payload.parameters }; queueMicrotask(init) }
    }
  } }
  Object.defineProperty(w, 'parent', { value: host })
  w.eval(bundle)
  const input = () => w.document.querySelector('.data-library-sidebar input')
  const reads = () => calls.filter(message => message.type === 'requestData')
  const busy = () => w.document.querySelector('main')?.getAttribute('aria-busy') === 'true'
  const setSearch = text => {
    Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set.call(input(), text)
    input().dispatchEvent(new w.Event('input', { bubbles: true }))
  }
  const change = async next => {
    scope = next; revision++
    const before = calls.filter(message => message.type === 'ready').length
    send({ type: 'hostEvent', event: { type: 'view.context.changed', data: { revision, ...(next ? { runtimeScope: next } : {}) } } })
    await until(() => calls.filter(message => message.type === 'ready').length > before)
    await new Promise(resolve => setImmediate(resolve))
  }
  if (holdingDirectory) await until(() => directoryPending.length === 1)
  else if (!hold) await until(() => (options.page ? w.document.querySelector('[data-catalog-entry],.explore-entry-action') : input()) && !busy())
  else await until(() => pending.length === 1)
  return { w, send, input, setSearch, reads, pending, busy, change, calls, directoryPending, preparationPending, detailPending,
    setHoldingDetail: value => { holdingDetail = value },
    setHoldingDirectory: value => { holdingDirectory = value }, setHoldingPreparation: value => { holdingPreparation = value }, setHolding: value => { holding = value },
    navigate: parameters => { query = { parameters }; init() } }
}

for (const projectId of ['project-a', null]) test(`conversation changes preserve the production data view within ${projectId ?? 'the Assistant'}`, async t => {
  const f = await fixture(t, { projectId, conversationId: null })
  const input = f.input(), sidebar = input.closest('aside')
  f.setSearch('keep my search'); sidebar.scrollTop = 73
  for (const conversationId of ['conversation-first', 'conversation-other', null]) {
    await f.change({ projectId, conversationId })
    await until(() => !f.busy())
    assert.ok(f.input() === input, 'retain the existing component DOM')
    assert.equal(input.value, 'keep my search')
    assert.equal(sidebar.scrollTop, 73)
    assert.equal(f.reads().length, 1, 'a new conversation does not change library ownership')
  }
})

const directoryReads = f => f.calls.filter(m => m.actionKey === 'resource-directory')
const card = f => f.w.document.querySelector('[data-catalog-entry]')
const button = (f, text) => [...f.w.document.querySelectorAll('button')].find(el => el.textContent === text)
const messages = require('../src/remote/locales/en.json')

for (const projectId of ['project-a', null]) for (const page of ['explore', 'templates']) {
  test(`${page} retains its directory DOM and scroll on first, switched and reset conversations in ${projectId ?? 'the Assistant'}`, async t => {
    const f = await fixture(t, { projectId, conversationId: null }, false, { page, parameters: { section: 'insights' } })
    const original = card(f), scroll = f.w.document.querySelector('main > div'); scroll.scrollTop = 83
    for (const conversationId of ['first', 'second', null]) {
      await f.change({ projectId, conversationId }); await until(() => !f.busy())
      assert.ok(card(f) === original, 'conversation routing must not remount the gallery')
      assert.equal(scroll.scrollTop, 83)
      assert.equal(f.reads().length, 1)
      assert.equal(directoryReads(f).length, 1)
    }
  })
}

test('Explore home and an open example preview survive a conversation change', async t => {
  const f = await fixture(t, undefined, false, { page: 'explore' })
  const home = f.w.document.querySelector('.explore-recreated')
  await f.change({ projectId: 'project-a', conversationId: 'first' })
  assert.ok(f.w.document.querySelector('.explore-recreated') === home)
  assert.equal(f.reads().length, 1)
  f.navigate({ section: 'insights' }); await until(() => card(f))
  f.w.document.querySelector('.explore-example-open').click()
  await until(() => f.w.document.querySelector('[role="dialog"]'))
  const preview = f.w.document.querySelector('[role="dialog"]')
  await f.change({ projectId: 'project-a', conversationId: null })
  assert.ok(f.w.document.querySelector('[role="dialog"]') === preview)
  assert.equal(directoryReads(f).length, 1)
})

for (const page of ['explore', 'templates']) test(`${page} resumes a pending directory without a full reload and discards late results`, async t => {
  const f = await fixture(t, undefined, false, { page, parameters: { section: 'insights' }, holdDirectory: true })
  f.setHoldingDirectory(false)
  await f.change({ projectId: 'project-a', conversationId: 'first' })
  await until(() => card(f))
  assert.equal(f.reads().length, 1)
  assert.equal(directoryReads(f).length, 2)
  f.directoryPending[0]('Stale example'); await new Promise(resolve => setImmediate(resolve))
  assert.doesNotMatch(card(f).textContent, /Stale example/)
  await f.change({ projectId: 'project-b', conversationId: null })
  await until(() => card(f) && directoryReads(f).length === 3)
  assert.equal(f.reads().length, 2, 'Project changes still revalidate all library data')
})

test('template search drafts survive while conversation-specific insertion status resets', async t => {
  const f = await fixture(t, undefined, false, { page: 'templates' })
  const search = f.w.document.querySelector('input')
  Object.getOwnPropertyDescriptor(f.w.HTMLInputElement.prototype, 'value').set.call(search, 'Unsubmitted search')
  search.dispatchEvent(new f.w.Event('input', { bubbles: true }))
  button(f, messages.templateUse).click()
  await until(() => button(f, messages.exploreInserted)?.disabled)
  await f.change({ projectId: 'project-a', conversationId: 'first' })
  await until(() => button(f, messages.templateUse) && !button(f, messages.templateUse).disabled)
  assert.ok(f.w.document.querySelector('input') === search)
  assert.equal(search.value, 'Unsubmitted search')
  assert.equal(directoryReads(f).length, 1)
})

test('conversation changes never replay an interrupted example preparation or insert its late result', async t => {
  const f = await fixture(t, undefined, false, { page: 'explore', parameters: { section: 'insights' } })
  f.setHoldingPreparation(true)
  button(f, messages.exploreStartTask).click(); await until(() => f.preparationPending.length === 1)
  await f.change({ projectId: 'project-a', conversationId: 'first' })
  await until(() => !button(f, messages.exploreStartTask).disabled)
  f.preparationPending[0](); await new Promise(resolve => setImmediate(resolve))
  assert.equal(f.preparationPending.length, 1)
  assert.equal(f.calls.filter(m => m.commandKey === 'assistant.composer.insert').length, 0)
  f.setHoldingPreparation(false); button(f, messages.exploreStartTask).click()
  await until(() => button(f, messages.exploreInserted)?.disabled)
  assert.equal(f.calls.filter(m => m.commandKey === 'assistant.composer.insert').length, 1)
  assert.equal(directoryReads(f).length, 1)
  assert.equal(f.w.document.querySelector('[role="alert"]'), null)
})

for (const holdDetail of [false, true]) test(`example preview ${holdDetail ? 'resumes an interrupted' : 'retains its completed'} detail read`, async t => {
  const f = await fixture(t, undefined, false, { page: 'explore', parameters: { section: 'insights' }, published: true, holdDetail })
  f.w.document.querySelector('.explore-example-open').click()
  await until(() => f.w.document.querySelector('[role="dialog"]'))
  if (holdDetail) await until(() => f.detailPending.length === 1)
  else await until(() => button(f, messages.exploreUse))
  const preview = f.w.document.querySelector('[role="dialog"]')
  f.setHoldingDetail(false)
  await f.change({ projectId: 'project-a', conversationId: 'first' })
  await until(() => button(f, messages.exploreUse))
  assert.ok(f.w.document.querySelector('[role="dialog"]') === preview)
  assert.equal(f.calls.filter(m => m.actionKey === 'resource-open').length, holdDetail ? 2 : 1)
  assert.equal(directoryReads(f).length, 1)
  if (holdDetail) { f.detailPending[0](); await new Promise(resolve => setImmediate(resolve)) }
  assert.equal(f.w.document.querySelector('[role="alert"]'), null)
  await f.change({ projectId: 'project-b', conversationId: null })
  await until(() => !f.w.document.querySelector('[role="dialog"]'))
})

test('project changes reload and remove the previous library state', async t => {
  const f = await fixture(t)
  const old = f.input(); f.setSearch('old project')
  await f.change({ projectId: 'project-b', conversationId: 'conversation-b' })
  await until(() => f.input() && !f.busy() && f.input() !== old)
  assert.equal(f.input().value, '')
  assert.equal(f.reads().length, 2)
  await f.change({ projectId: null, conversationId: null })
  await until(() => f.reads().length === 3 && !f.busy())
})

test('conversation creation during initial load retries in the new scope and rejects the old result', async t => {
  const f = await fixture(t, undefined, true)
  f.setHolding(false)
  await f.change({ projectId: 'project-a', conversationId: 'conversation-first' })
  await until(() => f.input() && !f.busy())
  assert.equal(f.reads().length, 2)
  const current = f.input(); f.setSearch('current')
  f.pending[0]({ meta: { canEdit: false, sources: [], datasets: [], page: 1, hasMore: false } })
  await new Promise(resolve => setImmediate(resolve))
  assert.ok(f.input() === current)
  assert.equal(current.value, 'current')
})

test('a cancelled library refresh resumes without dropping the retained component', async t => {
  const f = await fixture(t)
  const beforeNavigation = f.input()
  f.setHolding(true); f.navigate({ tab: 'datasets' })
  await until(() => f.pending.length === 1 && f.input() !== beforeNavigation)
  const current = f.input(); f.setSearch('unsent search')
  f.setHolding(false)
  await f.change({ projectId: 'project-a', conversationId: 'conversation-first' })
  await until(() => !f.busy())
  assert.equal(f.reads().length, 3)
  assert.ok(f.input() === current)
  assert.equal(current.value, 'unsent search')
})

test('unknown and non-conversation invalidations still revalidate library data', async t => {
  const f = await fixture(t)
  for (const scope of [{ projectId: 'project-a', conversationId: null }, undefined]) {
    const old = f.input(), count = f.reads().length
    f.setSearch('must reset')
    await f.change(scope)
    await until(() => f.input() && f.input() !== old && !f.busy())
    assert.equal(f.input().value, '')
    assert.equal(f.reads().length, count + 1)
  }
})

test('a late init cannot restore a prior conversation or reset current UI state', async t => {
  const f = await fixture(t)
  await f.change({ projectId: 'project-a', conversationId: 'conversation-first' })
  await until(() => !f.busy())
  const current = f.input(); f.setSearch('current')
  f.send({ type: 'init', scopeRevision: 1, runtimeScope: { projectId: 'project-old', conversationId: null }, initialQuery: { parameters: { tab: 'sources' } } })
  await new Promise(resolve => setImmediate(resolve))
  assert.ok(f.input() === current)
  assert.equal(current.value, 'current')
  assert.equal(f.reads().length, 1)
})
