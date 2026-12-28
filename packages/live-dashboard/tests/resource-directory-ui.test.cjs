const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { createRequire } = require('node:module')
const { randomUUID } = require('node:crypto')
const vm = require('node:vm')
const ts = require('typescript')
const { JSDOM } = createRequire(require.resolve('jest-environment-jsdom'))('jsdom')
const messages = require('../src/remote/locales/en.json')
test('resource directory pages', async t => {
  const dom = new JSDOM('<html lang="en"><body><div id="root"></div></body></html>', { url: 'https://view.test', pretendToBeVisual: true })
  const previous = new Map()
  const globals = ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'HTMLFormElement', 'HTMLButtonElement', 'HTMLSelectElement', 'NodeFilter', 'DocumentFragment', 'SVGElement',
    'Event', 'KeyboardEvent', 'MouseEvent', 'FocusEvent', 'Node', 'Element', 'CustomEvent', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']
  for (const key of [...globals, 'ResizeObserver', 'IS_REACT_ACT_ENVIRONMENT']) previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
  for (const key of globals) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: dom.window[key] })
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  dom.window.HTMLElement.prototype.scrollIntoView = function () {}
  const uiRequire = createRequire(require.resolve('@xpert-ai/plugin-shadcn-ui'))
  const React = uiRequire('react'), { act } = React, { createRoot } = uiRequire('react-dom/client')
  const ui = await import('@xpert-ai/plugin-shadcn-ui'), i18nUi = await import('@xpert-ai/plugin-shadcn-ui/i18n')
  const root = createRoot(document.getElementById('root'))
  t.after(async () => {
    await act(async () => root.unmount())
    // Radix restores focus asynchronously after the portal unmounts.
    await act(async () => new Promise(resolve => setTimeout(resolve, 100)))
    dom.window.close()
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else delete globalThis[key]
    }
  })
  let ready, scopeReset, mount = 0, canEdit = true, failNext = false, holdNext = false, scopeName = 'Scope A', delayed
  let currentQuery = {}, locale = 'en', exampleState = 'released', taskFailure = false, failInsert = false, holdTemplate = false, finishTemplate
  const calls = []
  const releaseId = randomUUID()
  const pageResult = input => ({ page: input.page, pageSize: input.pageSize, total: 25, items: [{
    id: releaseId, releaseId: exampleState === 'released' ? releaseId : null, kind: input.kind, title: `${scopeName} · ${input.search || input.kind}`, description: 'Synthetic directory entry',
    ...(input.audience === 'catalog' ? input.kind === 'example-task' ? { builtinKey: 'hotel-operations' } : input.kind === 'analysis-template' ? { builtinKey: 'analysis-template-growth-attribution' } : {} : {}),
    state: exampleState, version: '1.0.0', categories: [], features: [], requirements: []
  }] })
  const bridge = {
    startBridge(onInit, _onReceipt, onReset) { ready = onInit; scopeReset = onReset; return () => {} },
    captureViewScope: () => { const scope = scopeName; return () => { if (scope !== scopeName) throw Error('REMOTE_VIEW_SCOPE_CHANGED') } },
    async requestHost(type, request) {
      calls.push({ type, ...request })
      if (type === 'requestData') return { meta: { canEdit, sources: [], datasets: [], page: 1, hasMore: false } }
      if (type === 'invokeClientCommand') {
        if (request.commandKey === 'assistant.composer.insert') { if (failInsert) { failInsert = false; return { success: false, code: 'COMPOSER_UNAVAILABLE' } }; return { success: true } }
        assert.equal(request.commandKey, 'workbench.navigation.open')
        currentQuery = { parameters: request.payload.parameters }; ready(locale, currentQuery)
        return { success: true }
      }
      switch (request.actionKey) {
        case 'resource-directory': {
          if (failNext) { failNext = false; throw Error('DIRECTORY_TEMPORARILY_UNAVAILABLE') }
          const value = pageResult(request.input)
          if (holdNext) { holdNext = false; return new Promise(resolve => { delayed = () => resolve({ success: true, data: value }) }) }
          return { success: true, data: value }
        }
        case 'resource-open': return { success: true, data: { document: require('./library-v2-fixture.cjs').graph().template } }
        case 'resource-prepare-template':
        case 'resource-prepare-builtin-template': {
          const response = { success: true, data: { text: 'Read reference.html completely with sandbox_read_file, then save an unpublished draft with dashboard_create_html.', workspaceFiles: [{path:'tasks/authoring-reference.json',name:'authoring-reference.json',mimeType:'application/json',size:42}], skillNames: ['live-dashboard'] } }
          if (holdTemplate) { holdTemplate = false; return new Promise(resolve => { finishTemplate = () => resolve(response) }) }
          return response
        }
        case 'resource-prepare-component': return { success: true, data: { text: 'Component', workspaceFiles: [{path:'components/component-recipe.json',name:'component-recipe.json',mimeType:'application/json',size:100},{path:'components/component.js',name:'component.js',mimeType:'text/plain',size:200}], skillNames:['live-dashboard'] } }
        case 'resource-prepare-theme': return { success: true, data: { text: 'Theme', workspaceFiles: [{path:'themes/theme-recipe.json',name:'theme-recipe.json',mimeType:'application/json',size:100},{path:'themes/theme.css',name:'theme.css',mimeType:'text/css',size:200}], skillNames:['live-dashboard'] } }
        case 'resource-jobs': return { success: true, data: [] }
        case 'resource-prepare-builtin-task':
          if (taskFailure) { taskFailure = false; throw Error('STORAGE_UNAVAILABLE') }
        case 'resource-prepare-task': return { success: true, data: { text: 'Task', workspaceFiles: [], skillNames: [] } }
        default: throw Error(`Unexpected directory action: ${request.actionKey}`)
      }
    }
  }
  const modules = new Map()
  function load(name) {
    if (modules.has(name)) return modules.get(name)
    const exports = {}; modules.set(name, exports)
    const path = require.resolve(`../src/remote/${name}`)
    const code = ts.transpileModule(readFileSync(path, 'utf8'), { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true
    } }).outputText
    vm.runInNewContext(code, { exports, window: dom.window, document, console, Error, crypto: { randomUUID }, require: id => {
      if (id === 'react') return React
      if (id === '@xpert-ai/plugin-shadcn-ui') return ui
      if (id === './bridge') return bridge
      if (id === '@xpert-ai/plugin-shadcn-ui/i18n') return i18nUi
      if (/\.svg\?raw$/.test(id)) return '<svg/>'
      if (/\.(svg|webp|png)$/.test(id)) return 'data:image/svg+xml,<svg/>'
      if (id === './explore-covers') return { exploreCovers: Object.fromEntries(require('../examples/explore.json').map(({ key }) => [key, 'https://assets.test/' + key + '.webp'])) }
      if (['./library-catalog','./library-catalog-images'].includes(id)) return load(id.slice(2) + '.ts')
      if (id === './i18n') return load('i18n.ts')
      if (id === './library-context') return load('library-context.ts')
      if (id === './library-data') return { DataLibrary: () => React.createElement('div', { 'data-private-data': true }, 'Private Dataset panel') }
      if (id.startsWith('./locales/')) return require(`../src/remote/${id}`)
      if (id === './library-gateway') return load('library-gateway.ts')
      if (['./explore-view', './resource-library', './library-directory', './resource-image', './resource-detail', './resource-import'].includes(id)) return load(id.slice(2) + '.tsx')
      if (id === './read-only-examples') return load('read-only-examples.tsx')
      return require(id.startsWith('../lib/') ? id.replace('../lib/', '../dist/lib/') : id)
    } }, { filename: path })
    return exports
  }
  const { LibraryApp } = load('library-app.tsx')
  const button = text => [...document.querySelectorAll('button')].find(element => element.textContent === text || element.getAttribute('aria-label') === text)
  const requests = () => calls.filter(call => call.actionKey === 'resource-directory')
  async function reset(page = 'templates', parameters = {}, editable = true) {
    canEdit = editable; failInsert = false; holdTemplate = false; failNext = false; holdNext = false; exampleState = 'released'; scopeName = 'Scope A'; calls.length = 0; currentQuery = { parameters }; locale = 'en'
    await act(async () => root.render(React.createElement(LibraryApp, { page, key: ++mount })))
    await act(async () => ready(locale, currentQuery))
  }
  async function click(element) { assert.ok(element); await act(async () => element.click()) }
  async function tab(label) {
    const element = [...document.querySelectorAll('[role=tab]')].find(item => item.textContent === label); assert.ok(element)
    await act(async () => element.dispatchEvent(new dom.window.MouseEvent('mousedown', { bubbles: true, button: 0 })))
  }
  async function search(value, submit = true) {
    const input = document.querySelector(`input[aria-label="${messages.catalogSearch}"]`)
    await act(async () => { Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(input, value); input.dispatchEvent(new dom.window.Event('input', { bubbles: true })) })
    if (submit) await act(async () => input.form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })))
  }
  await t.test('search, pagination and template-kind selection preserve navigation parameters', async () => {
    await reset()
    assert.equal(requests().at(-1).input.kind, 'analysis-template')
    assert.equal(requests().at(-1).input.audience, 'catalog')
    await search('Quarterly')
    assert.equal(requests().at(-1).input.search, 'Quarterly')
    await click(button(messages.catalogNext))
    assert.equal(requests().at(-1).input.page, 2)
    await tab(messages.libThemes)
    assert.equal(requests().at(-1).input.kind, 'visual-theme'); assert.equal(requests().at(-1).input.page, 1)
    assert.equal(currentQuery.parameters.catalogKind, 'visual-theme')
    assert.equal(currentQuery.parameters.search, 'Quarterly')
    await click(button(messages.catalogImport))
    assert.ok(document.querySelector('input[type=file]'))
    assert.ok(calls.some(call => call.actionKey === 'resource-jobs'))
  })
  await t.test('themes hand off their exact recipe directly with a floating notice and no details or sending', async () => {
    await reset(); await tab(messages.libThemes)
    await click(button(messages.themeUse))
    const preparation = calls.find(c => c.actionKey === 'resource-prepare-theme')
    assert.equal(preparation.input.releaseId, releaseId)
    const insertion = calls.find(c => c.commandKey === 'assistant.composer.insert')
    assert.match(insertion.payload.text, /visual theme/)
    assert.deepEqual(insertion.payload.workspaceFiles.map(x=>x.name), ['theme-recipe.json','theme.css'])
    assert.equal(document.querySelector('[role=dialog]'), null)
    assert.equal(document.querySelector('.library-notification').parentElement, document.body)
    assert.equal(calls.filter(c=>c.type==='invokeClientCommand').every(c=>c.commandKey==='assistant.composer.insert'||c.commandKey==='workbench.navigation.open'),true)
  })
  await t.test('templates insert directly with no details, retry the same intent, and do not send', async () => {
    await reset()
    assert.equal(document.querySelectorAll('[data-catalog-entry] button').length, 1)
    assert.equal(calls.filter(c => c.actionKey === 'resource-prepare-builtin-template').length, 0)
    failInsert = true
    await click(button(messages.templateUse))
    assert.match(document.querySelector('[role=alert]').textContent, /COMPOSER_UNAVAILABLE/)
    assert.equal(document.querySelector('[role=dialog]'), null)
    await click(button(messages.templateUse))
    const preparations = calls.filter(c => c.actionKey === 'resource-prepare-builtin-template')
    assert.equal(preparations.length, 2)
    assert.equal(preparations[0].input.requestId, preparations[1].input.requestId)
    assert.equal(preparations[0].input.key, 'analysis-template-growth-attribution')
    assert.equal(preparations[0].input.inputs, undefined)
    const commands = calls.filter(c => c.type === 'invokeClientCommand')
    assert.ok(commands.every(c => c.commandKey === 'assistant.composer.insert'))
    assert.match(commands.at(-1).payload.workspaceFiles[0].name, /authoring-reference/)
    assert.ok(commands.at(-1).payload.text.includes(messages.templateDemoHint))
    assert.match(commands.at(-1).payload.text, /reference\.html.*sandbox_read_file.*dashboard_create_html/)
    assert.equal(button(messages.exploreInserted).disabled, true)
    await click(button(messages.exploreInserted))
    assert.equal(calls.filter(c => c.actionKey === 'resource-prepare-builtin-template').length, 2)
  })
  await t.test('imported templates insert their exact input contract for conversational data selection', async () => {
    await reset('templates', {catalogAudience:'mine'})
    await click(button(messages.templateUse))
    assert.equal(document.querySelector('[role=dialog]'), null)
    const prepared = calls.find(c => c.actionKey === 'resource-prepare-template')
    assert.equal(prepared.input.releaseId, releaseId)
    assert.equal(prepared.input.inputs, undefined)
    const draft = calls.find(c => c.commandKey === 'assistant.composer.insert').payload
    assert.equal(draft.skillNames[0], 'live-dashboard')
    assert.equal(draft.workspaceFiles[0].name, 'authoring-reference.json')
    assert.match(draft.text, /reference\.html.*sandbox_read_file.*dashboard_create_html/)
  })
  await t.test('template preparation respects read-only access and drops stale scope results', async () => {
    await reset('templates', {}, false)
    assert.equal(button(messages.templateUse).disabled, true)
    await click(button(messages.templateUse))
    assert.equal(calls.filter(c => c.actionKey === 'resource-prepare-builtin-template').length, 0)
    await reset(); holdTemplate = true
    await click(button(messages.templateUse))
    await click(button(messages.templateUse))
    assert.equal(calls.filter(c => c.actionKey === 'resource-prepare-builtin-template').length, 1)
    await act(async () => { scopeName = 'Scope B'; scopeReset(); ready(locale, {parameters:{}}) })
    await act(async () => finishTemplate())
    assert.equal(calls.filter(c => c.commandKey === 'assistant.composer.insert').length, 0)
    assert.equal(button(messages.templateUse).disabled, false)
  })
  await t.test('components insert their implementation directly with a floating notice and no detail dialog', async () => {
    await reset('templates', {catalogKind:'component'})
    await click(button(messages.componentUse))
    assert.equal(document.querySelector('[role=dialog]'), null)
    assert.equal(calls.filter(c => c.actionKey === 'resource-prepare-component').length, 1)
    const inserted = calls.find(c => c.commandKey === 'assistant.composer.insert').payload
    assert.equal(inserted.workspaceFiles[1].name, 'component.js')
    assert.ok(inserted.text.includes('Scope A'))
    assert.equal(document.querySelector('.library-notification').parentElement, document.body)
    assert.ok(calls.filter(c => c.type === 'invokeClientCommand').every(c => c.commandKey === 'assistant.composer.insert'))
    await reset('templates', {catalogKind:'component'}, false)
    assert.equal(button(messages.componentUse).disabled, true)
  })
  await t.test('a failed page can retry without changing its filters', async () => {
    await reset(); failNext = true; await search('Retry')
    assert.match(document.querySelector('[role=alert]').textContent, /DIRECTORY_TEMPORARILY_UNAVAILABLE/)
    await click(button(messages.refresh))
    assert.match(document.querySelector('[data-catalog-entry]').textContent, /Retry/)
    assert.equal(requests().at(-1).input.search, 'Retry')
  })
  await t.test('locale-only initialization preserves an unsubmitted search', async () => {
    await reset(); await search('Not submitted', false)
    locale = 'zh-Hans'; await act(async () => ready(locale, currentQuery))
    assert.equal(document.querySelector('input').value, 'Not submitted')
    assert.equal(requests().at(-1).input.locale, 'zh-Hans')
    assert.equal(requests().at(-1).input.search, '')
  })
  await t.test('switching project scope discards a late directory response', async () => {
    await reset(); holdNext = true; await search('Old request')
    assert.ok(delayed)
    await act(async () => { scopeName = 'Scope B'; scopeReset(); currentQuery = { parameters: {} }; ready(locale, currentQuery) })
    assert.match(document.querySelector('[data-catalog-entry]').textContent, /Scope B/)
    await act(async () => delayed())
    assert.doesNotMatch(document.querySelector('[data-catalog-entry]').textContent, /Scope A|Old request/)
  })
  await t.test('Add Data is private to its scope and denies read-only dataset management', async () => {
    await reset('data', {}, false)
    assert.match(document.body.textContent, new RegExp(messages.draftAccessDenied))
    assert.equal(button(messages.catalogPublicData), undefined)
    assert.equal(requests().length, 0)
    assert.equal(document.querySelector('[data-private-data]'), null)
  })
  await t.test('examples expose composer preparation while read-only users cannot start tasks', async () => {
    await reset('explore', { section: 'insights' }, false)
    assert.equal(requests().at(-1).input.kind, 'example-task')
    const uses = [...document.querySelectorAll('button')].filter(element => element.textContent === messages.exploreStartTask)
    assert.ok(uses.length); assert.ok(uses.every(element => element.disabled))
    assert.equal(calls.filter(call => call.actionKey === 'resource-prepare-task').length, 0)
  })
  await t.test('showcase ignores hidden directory filters while keeping pagination and task preparation', async () => {
    await reset('explore', { section: 'insights', catalogAudience: 'mine', catalogKind: 'visual-theme', category: 'risk', search: 'Hidden filter', appearance: 'dark' })
    assert.deepEqual({ ...requests().at(-1).input }, { kind: 'example-task', audience: 'catalog', page: 1, pageSize: 12, search: '', category: '', appearance: 'all', locale: 'en' })
    assert.equal(document.querySelector('[role=tab]'), null)
    assert.equal(document.querySelector('input'), null)
    assert.equal(button(messages.catalogImport), undefined)
    await click(button(messages.catalogNext))
    assert.equal(requests().at(-1).input.page, 2)
    await click(button(messages.exploreStartTask))
    assert.equal(calls.filter(call => call.actionKey === 'resource-prepare-task').length, 0, 'catalog Start must not reuse an older imported task')
    assert.equal(calls.filter(call => call.actionKey === 'resource-prepare-builtin-task').length, 1)
    assert.equal(calls.filter(call => call.commandKey === 'assistant.composer.insert').length, 1)
    assert.ok(button(messages.exploreInserted).disabled)
  })
  await t.test('resource management remains reachable with real private and public scopes', async () => {
    await reset('explore')
    await click(button(messages.exploreManage))
    assert.equal(currentQuery.parameters.section, 'resources')
    assert.equal(requests().at(-1).input.audience, 'mine')
    await tab(messages.catalogPublic)
    assert.equal(requests().at(-1).input.audience, 'public')
    await click(button(messages.catalogImport))
    assert.ok(document.querySelector('input[type=file]'))
  })
  await t.test('uninstalled built-in examples start without an upload and retry the same request on failure', async () => {
    await reset('explore')
    exampleState = 'not-installed'
    await click(button(messages.exploreInsights))
    assert.equal(button(messages.exploreTaskSetup), undefined)
    taskFailure = true
    await click(button(messages.exploreStartTask))
    assert.match(document.querySelector('[role=alert]').textContent, /STORAGE_UNAVAILABLE/)
    assert.equal(calls.filter(call => call.commandKey === 'assistant.composer.insert').length, 0)
    await click(button(messages.exploreStartTask))
    const starts = calls.filter(call => call.actionKey === 'resource-prepare-builtin-task')
    assert.equal(starts.length, 2)
    assert.equal(starts[0].input.requestId, starts[1].input.requestId)
    assert.equal(starts[0].input.key, 'hotel-operations')
    assert.equal(calls.filter(call => call.commandKey === 'assistant.composer.insert').length, 1)
    assert.equal(document.querySelector('input[type=file]'), null)
    assert.ok(button(messages.exploreInserted).disabled)
  })
  await t.test('built-in details offer Start instead of a manual ZIP import', async () => {
    await reset('explore')
    exampleState = 'not-installed'
    await click(button(messages.exploreInsights))
    await click(document.querySelector('.explore-example-open'))
    assert.match(document.querySelector('[role=dialog]').textContent, new RegExp(messages.exploreBuiltinHint))
    assert.equal(button(messages.catalogImport), undefined)
    await click([...document.querySelector('[role=dialog]').querySelectorAll('button')].find(e => e.textContent === messages.exploreStartTask))
    assert.equal(calls.filter(call => call.actionKey === 'resource-prepare-builtin-task').length, 1)
    assert.equal(calls.filter(call => call.commandKey === 'assistant.composer.insert').length, 1)
  })
  await t.test('read-only users cannot install bundled examples', async () => {
    await reset('explore', {}, false)
    exampleState = 'not-installed'
    await click(button(messages.exploreInsights))
    assert.equal(button(messages.exploreStartTask).disabled, true)
    assert.equal(calls.filter(call => call.actionKey === 'resource-prepare-builtin-task').length, 0)
  })
})
