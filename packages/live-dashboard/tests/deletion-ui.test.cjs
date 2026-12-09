const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { createRequire } = require('node:module')
const { randomUUID } = require('node:crypto')
const vm = require('node:vm')
const ts = require('typescript')
const { JSDOM } = createRequire(require.resolve('jest-environment-jsdom'))('jsdom')
const example = require('../examples/postgres-sales.json')

// Exercise the supported single-document and read-only entries. Asset collection navigation
// is covered by asset-library-browser.mjs; the old combined picker/editor entry is retired.
async function setup(t) {
  const dom = new JSDOM('<html><body><div id="root"></div></body></html>', { url: 'https://view.test', pretendToBeVisual: true })
  const previous = new Map()
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'HTMLFormElement', 'HTMLButtonElement', 'NodeFilter', 'DocumentFragment', 'SVGElement', 'HTMLSelectElement', 'Event', 'KeyboardEvent', 'MouseEvent', 'FocusEvent', 'Node', 'Element', 'CustomEvent', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: dom.window[key] })
  }
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  dom.window.HTMLElement.prototype.scrollIntoView = function () {}
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  // The UI package may live in the parent pnpm workspace; use its React instance.
  const uiRequire = createRequire(require.resolve('@xpert-ai/plugin-shadcn-ui'))
  const React = uiRequire('react'), { act } = React
  const ui = await import('@xpert-ai/plugin-shadcn-ui'), i18nUi = await import('@xpert-ai/plugin-shadcn-ui/i18n')
  const { createRoot } = uiRequire('react-dom/client')
  let root, ready, created, scopeReset, rejectDelete = false, releaseDelete, holdOpen = false, releaseOpen
  const closeRequests = [], calls = [], navigation = [], selections = [], assistantRequests = [], viewRequests = []
  const projects = [{ id: randomUUID(), name: 'Project A' }, { id: randomUUID(), name: 'Project B' }]
  let currentProject = projects[0], navigationSuccess = true, projectContextVisible = true
  const projectNavigation = []
  let surface = 'document'
  let viewMode = 'draft'; const versionId = randomUUID()
  const items = [1, 2].map(n => ({ artifactId: randomUUID(), title: `Dashboard ${n}`, draftRevision: n,
    canDelete: true, isDraft: true, updatedAt: `2026-10-2${n}T01:00:00Z`,
    manifest: { ...example, id: randomUUID(), title: `Dashboard ${n}`, bindings: [], charts: [], tables: [], controls: [] } }))
  let dashboards = [...items], pickerProjects, pickerDashboards, excludeSelected = false, heldSearch, releasePicker, failedPage
  const pickerRequests = []
  const bridge = {
    startBridge: (callback, onCreated, onReset) => { ready = callback; created = onCreated; scopeReset = () => { load('picker-cache.ts').invalidatePickerCache(); onReset() }; return () => {} },
    onPrepareClose: () => () => {}, isViewVisible: () => true, isWorkbenchPresentation: () => surface === 'shared', captureViewScope: () => () => {},
    selectDashboard: async target => { selections.push(target) },
    navigateDashboard: async (_target, id) => { navigation.push(id) },
    requestHost: async (kind, request) => {
      if (kind === 'requestData') {
        viewRequests.push(request.query)
        const id = request.query.parameters.artifactId
        const mode = request.query.parameters.mode ?? viewMode
        const saved = dashboards.find(item => item.artifactId === id) ?? dashboards[0]
        const response = { meta: { currentProject: projectContextVisible ? currentProject : undefined, dashboards: excludeSelected ? dashboards.filter(item => item.artifactId !== id) : dashboards, selectedDashboard: id ? saved : undefined, sources: [], access: { project: surface !== 'legacy', canEdit: true, canManage: true, canReadDraft: true, archived: false }, mode, navigationTarget: { target: 'workbench.view', viewKey: 'live-dashboard__live-dashboard' },
          ...(id || dom.window.__DASHBOARD_READ_ONLY__ ? { saved: mode === 'published' ? { ...saved, isDraft: false, versionId, versionNumber: 1, draftRevision: undefined } : saved, versions: [] } : {}) } }
        if (holdOpen) {
          holdOpen = false
          await new Promise(resolve => { releaseOpen = resolve })
        }
        return response
      }
      if (kind === 'invokeClientCommand' && request.commandKey === 'workbench.content.close') { closeRequests.push(request); return { success: true } }
      if (kind === 'invokeClientCommand' && request.commandKey === 'workbench.content.resolve') return { success: true, navigation: { target: 'workbench.view', viewKey: 'live-dashboard__dashboard', selectionId: request.payload.resourceId, parameters: { contentId: request.payload.resourceId } } }
      if (kind === 'invokeClientCommand' && request.commandKey === 'workbench.navigation.open') { projectNavigation.push(request.payload); return { success: navigationSuccess } }
      if (kind === 'invokeClientCommand' && request.commandKey === 'assistant.chat.send_message') { assistantRequests.push({ ...request.payload, selection: selections.at(-1), projectId: projectContextVisible ? currentProject.id : undefined }); return { success: true } }
      if (kind === 'executeAction' && ['projects', 'dashboards', 'available-dashboards'].includes(request.actionKey)) {
        pickerRequests.push(request)
        const { search } = request.input
        const page = request.input.page ?? (Number(request.input.cursor ?? 0) / 20 + 1)
        const source = request.actionKey === 'projects' ? pickerProjects ?? projects : pickerDashboards ?? dashboards
        const matches = source.filter(item => `${item.name ?? item.title ?? ''}`.toLowerCase().includes(search.toLowerCase()))
        if (request.actionKey !== 'projects' && page === failedPage) { failedPage = undefined; throw Error('OFFLINE') }
        const result = { success: true, data: { items: matches.slice((page - 1) * 20, page * 20), page, hasMore: matches.length > page * 20, canEdit: true, mode: 'draft' } }
        if (request.actionKey !== 'projects' && search === heldSearch) {
          heldSearch = undefined
          await new Promise(resolve => { releasePicker = resolve })
        }
        if (request.actionKey === 'available-dashboards') return { success: true, data: {
          ...result.data, sharedAvailable: true, nextCursor: result.data.hasMore ? String(page * 20) : null,
          items: result.data.items.map(dashboard => ({ resource: { kind: 'project-content', id: dashboard.artifactId }, title: dashboard.title,
            projectId: request.input.projectId, access: { canOpen: true, canEdit: true, analysis: 'none' }, dashboard }))
        } }
        return result
      }
      if (kind === 'executeAction') {
        calls.push(request)
        assert.equal(request.actionKey, 'delete')
        if (rejectDelete) throw Error('ARTIFACT_DRAFT_CONFLICT')
        await new Promise(resolve => { releaseDelete = resolve })
        dashboards = dashboards.filter(item => item.artifactId !== request.input.artifactId)
        load('picker-cache.ts').invalidatePickerCache()
        return { success: true, data: { artifactId: request.input.artifactId } }
      }
      return { success: true }
    }
  }
  const modules = new Map()
  function load(name) {
    if (modules.has(name)) return modules.get(name)
    const api = {}; modules.set(name, api)
    const path = require.resolve(`../src/remote/${name}`)
    const code = ts.transpileModule(readFileSync(path, 'utf8'), { compilerOptions: {
      // Match the remote bundle's classic JSX transform, including its React import requirement.
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true
    } }).outputText
    vm.runInNewContext(code, { exports: api, window: dom.window, document: dom.window.document, console, Error,
      require: id => {
        if (id === 'react') return React
        if (id === '@xpert-ai/plugin-shadcn-ui') return ui
        if (id === '@xpert-ai/plugin-shadcn-ui/i18n') return i18nUi
        if (id === '@xpert-ai/plugin-sdk/artifact-document') return { installArtifactDocumentFramePolicy() {} }
        if (id === 'react-dom/client') return { createRoot: element => { root = createRoot(element); return root } }
        if (id === './picker-cache') return load('picker-cache.ts')
        if (id === './bridge') return bridge
        if (id === './example-onboarding') return { ExampleOnboarding: () => null }
        if (id === './open-dashboard-tab') return load('open-dashboard-tab.ts')
        if (id.endsWith('.css')) return {}
        if (id === './html-dashboard') return { HtmlDashboard: React.forwardRef(() => null) }
        if (id === './standard-dashboard') return { StandardDashboard: () => null }
        if (['./sources-panel', './import-dialog', './import-targets'].includes(id)) return load(id.slice(2) + '.tsx')
        if (id === './evidence-app') return { EvidenceApp: () => null }
        if (id === './asset-library') return { AssetLibraryApp: () => null }
        if (id === './library-app') return { LibraryApp: () => null }
        if (id === './library-gateway') return load('library-gateway.ts')
        if (id === './share-dialog') return { ShareDialog: () => null }
        if (id === './i18n') return load('i18n.ts')
        if (id === './toolbar-menu') return load('toolbar-menu.tsx')
        if (id === './discovered-dashboard-column') return load('discovered-dashboard-column.tsx')
        if (id === './dashboard-discovery-data') return load('dashboard-discovery-data.ts')
        if (id === './dashboard-status-badge') return load('dashboard-status-badge.tsx')
        if (id === './dashboard-picker') return load('dashboard-picker.tsx')
        if (id === './save-progress') return load('save-progress.ts')
        if (id === './picker-data') return load('picker-data.ts')
        if (id === './dashboard-starter') return load('dashboard-starter.tsx')
        if (id.startsWith('./locales/')) return require(`../src/remote/${id}`)
        return require(id.startsWith('../lib/') ? id.replace('../lib/', '../dist/lib/') : id)
      }
    }, { filename: path })
    return api
  }
  const flush = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 100)) }) }
  const click = async element => { assert.ok(element); await act(async () => { if (element.matches('[data-slot=dropdown-menu-trigger]')) element.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); else element.click() }); await flush() }
  const button = label => [...document.querySelectorAll('button,[role=menuitem],[role=menuitemradio]')].find(element => element.getAttribute('aria-label') === label || element.textContent === label)
  const picker = () => document.querySelector('[aria-label="Select project and dashboard"]')
  const dialog = () => document.querySelector('[role="alertdialog"]')
  t.after(async () => {
    await act(async () => root?.unmount()); await flush(); dom.window.close()
    for (const [key, descriptor] of previous) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key] }
    delete globalThis.ResizeObserver; delete globalThis.IS_REACT_ACT_ENVIRONMENT
  })
  async function reset(readOnly = false, mode = 'draft', outsideFirstPage = false, requestedSurface = 'document', personalScope = false) {
    surface = requestedSurface
    projectContextVisible = !personalScope
    dom.window.__DASHBOARD_SINGLE__ = surface === 'document'
    excludeSelected = outsideFirstPage
    viewMode = mode
    await act(async () => root?.unmount())
    modules.clear(); dashboards = [...items]; calls.length = 0; navigation.length = 0; selections.length = 0; assistantRequests.length = 0
    pickerProjects = undefined; pickerDashboards = undefined; pickerRequests.length = 0; heldSearch = undefined; failedPage = undefined
    closeRequests.length = 0; rejectDelete = false; holdOpen = false; releaseOpen = undefined; currentProject = projects[0]; projectNavigation.length = 0; navigationSuccess = true; viewRequests.length = 0
    dom.window.__DASHBOARD_READ_ONLY__ = readOnly
    document.body.innerHTML = '<div id="root"></div>'
    await act(async () => load('main.tsx'))
    await act(async () => ready('en-US', readOnly || personalScope ? {} : { selectionId: items[0].artifactId }))
    await flush()
  }
  return { reset, projects, projectNavigation, pickerRequests, assistantRequests,
    holdSearch: value => { heldSearch = value },
    failPage: value => { failedPage = value },
    finishPicker: async () => { await act(async () => releasePicker()); await flush() },
    scrollBottom: async label => {
      const list = document.querySelector(`section[aria-label="${label}"] [cmdk-list]`)
      Object.defineProperties(list, { scrollTop: { configurable: true, value: 100 }, clientHeight: { configurable: true, value: 200 }, scrollHeight: { configurable: true, value: 300 } })
      await act(async () => list.dispatchEvent(new dom.window.Event('scroll', { bubbles: true }))); await flush()
    },
    setPickerFixtures: (p, d) => { pickerProjects = p; pickerDashboards = d },
    fill: async (label, value) => {
      const input = document.querySelector(`input[aria-label="${label}"]`)
      await act(async () => { Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(input, value); input.dispatchEvent(new dom.window.Event('input', { bubbles: true })) })
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 250)) })
    },
    failNavigation: () => { navigationSuccess = false },
    hostProjectChange: async () => { currentProject = projects[1]; dashboards = []; await act(async () => { scopeReset(); ready('en-US', { parameters: { picker: 'dashboards' } }) }); await flush() },
    items, versionId, calls, closeRequests, navigation, selections, click, button, picker, dialog, viewRequests,
    revise: (id, revision) => { dashboards = dashboards.map(item => item.artifactId === id ? { ...item, draftRevision: revision, title: `Updated r${revision}`, manifest: { ...item.manifest, title: `Updated r${revision}` } } : item) },
    failDelete: value => { rejectDelete = value },
    finishDelete: async () => { await act(async () => releaseDelete()); await flush() },
    notify: async (id, hold = false) => { holdOpen = hold; await act(async () => created(id)); await flush() },
    finishOpen: async () => { await act(async () => releaseOpen()); await flush() },
    remaining: () => dashboards
  }
}

test('dashboard deletion UI', async t => {
  const harness = await setup(t)
  await t.test('a successful draft receipt reloads metadata and exact Assistant revision without navigating', async () => {
    await harness.reset()
    const id = harness.items[0].artifactId
    harness.revise(id, 4)
    await harness.notify(id)
    assert.match(document.querySelector('header').textContent, /Updated r4/)
    assert.equal(harness.selections.at(-1).draftRevision, 4)
    assert.equal(harness.selections.at(-1).artifactId, id)
    assert.equal(harness.navigation.length, 0)
  })
  await t.test('a receipt for another dashboard does not replace the selected dashboard', async () => {
    await harness.reset()
    harness.revise(harness.items[1].artifactId, 5)
    await harness.notify(harness.items[1].artifactId)
    assert.equal(harness.selections.at(-1).artifactId, harness.items[0].artifactId)
    assert.doesNotMatch(document.querySelector('header').textContent, /Updated r5/)
  })
  await t.test('a new draft receipt preserves an explicitly selected published version', async () => {
    await harness.reset(false, 'published')
    harness.revise(harness.items[0].artifactId, 6)
    await harness.notify(harness.items[0].artifactId)
    assert.equal(harness.selections.at(-1).versionId, harness.versionId)
    assert.doesNotMatch(document.querySelector('header').textContent, /Updated r6/)
  })
  await t.test('published selection reaches Assistant context and editing selects its draft', async () => {
    await harness.reset(false, 'published')
    assert.deepEqual(JSON.parse(JSON.stringify(harness.selections.at(-1))), { artifactId: harness.items[0].artifactId, versionId: harness.versionId })
    await harness.click(harness.button('More actions')); await harness.click(harness.button('Edit working draft'))
    assert.deepEqual(JSON.parse(JSON.stringify(harness.selections.at(-1))), { artifactId: harness.items[0].artifactId, draftRevision: harness.items[0].draftRevision })
  })
  await t.test('authenticated share opens the host-resolved target without editor context or navigation', async () => {
    await harness.reset(true, 'published')
    assert.equal(document.querySelector('h1').textContent, harness.items[0].title)
    assert.equal(harness.picker(), null)
    assert.deepEqual(harness.selections, [])
    assert.deepEqual(harness.navigation, [])
    assert.equal(harness.button('Refresh'), undefined, 'read-only refresh belongs to the dashboard menu')
    assert.ok(document.querySelector('header [aria-label="Dashboard menu"]'))
    await harness.click(harness.button('Dashboard menu'))
    assert.ok(document.querySelector('[role="menu"]'))
    for (const label of ['Edit working draft', 'Import dashboard file', 'Team sharing', 'Delete dashboard']) {
      assert.equal(harness.button(label), undefined)
    }
    const before = harness.viewRequests.length
    await harness.click(harness.button('Refresh'))
    assert.equal(harness.viewRequests.length, before + 1)
    assert.equal(harness.viewRequests.at(-1).parameters.versionId, harness.versionId)
    assert.equal(document.querySelector('[role="menu"]'), null)
    assert.deepEqual(harness.selections, [])
    assert.deepEqual(harness.navigation, [])
  })
  await t.test('More deletion confirms the current identity and preserves the selection on failure', async () => {
    await harness.reset()
    const { items, calls, navigation, selections, click, button, picker, dialog, failDelete, finishDelete, remaining } = harness
    await click(button('More actions')); await click(button('Delete dashboard'))
    assert.match(dialog().textContent, /Dashboard 1/)
    assert.match(dialog().textContent, new RegExp(items[0].artifactId))
    await click(button('Cancel')); assert.equal(calls.length, 0)
    await click(button('More actions')); await click(button('Delete dashboard'))
    failDelete(true); await click(button('Delete dashboard'))
    assert.match(dialog().textContent, /ARTIFACT_DRAFT_CONFLICT/)
    assert.match(document.querySelector('header h1').textContent, /Dashboard 1/)
    await click(button('Cancel')); failDelete(false)
    await click(button('More actions')); await click(button('Delete dashboard')); await click(button('Delete dashboard'))
    assert.equal(button('Deleting…').disabled, true)
    await finishDelete()
    assert.equal(dialog(), null)
    assert.equal(picker(), null)
      assert.equal(harness.closeRequests.length, 1)
    assert.equal(selections.at(-1), null)
    assert.equal(navigation.at(-1), undefined)
    assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1).input)), { artifactId: items[0].artifactId, expectedRevision: 1, confirmed: true })
    assert.equal(remaining().length, 1)
  })
  await t.test('a published dashboard outside the first list page can be deleted with its current draft revision', async () => {
    await harness.reset(false, 'published', true)
    await harness.click(harness.button('More actions')); await harness.click(harness.button('Delete dashboard'))
    assert.match(harness.dialog().textContent, /Dashboard 1/)
    await harness.click(harness.button('Delete dashboard')); await harness.finishDelete()
    assert.equal(harness.calls.at(-1).input.expectedRevision, 1)
    assert.equal(harness.remaining().length, 1)
  })

  for (const hold of [false, true]) {
    await t.test(`deletion clears the same dashboard with an Assistant update ${hold ? 'deferred during deletion' : 'loaded before deletion'}`, async () => {
      await harness.reset()
      const { items, navigation, selections, click, button, picker, finishDelete, notify, viewRequests } = harness
      await click(button('More actions')); await click(button('Delete dashboard'))
      if (!hold) await notify(items[0].artifactId)
      await click(button('Delete dashboard'))
      const requestsBeforeReceipt = viewRequests.length
      if (hold) {
        await notify(items[0].artifactId)
        assert.equal(viewRequests.length, requestsBeforeReceipt, 'a save receipt waits for the pending delete')
      }
      await finishDelete()
      assert.equal(picker(), null)
      assert.equal(harness.closeRequests.length, 1)
      assert.equal(!!document.querySelector('header .toolbar-version'), false)
      assert.equal(selections.at(-1), null)
      assert.equal(navigation.at(-1), undefined)
    })
  }

  await t.test('a failed deletion still allows subsequent Assistant updates', async () => {
    await harness.reset()
    const { items, selections, click, button, picker, dialog, failDelete, notify } = harness
    await click(button('More actions')); await click(button('Delete dashboard'))
    failDelete(true)
    await click(button('Delete dashboard'))
    assert.match(dialog().textContent, /ARTIFACT_DRAFT_CONFLICT/)
    await click(button('Cancel'))
    await notify(items[0].artifactId)
    assert.match(document.querySelector('header h1').textContent, /Dashboard 1/)
    assert.equal(selections.at(-1).artifactId, items[0].artifactId)
  })
})


test('dashboard workbench surfaces', async t => {
  const h = await setup(t)
  await t.test('single document owns its toolbar and ignores another dashboard receipt', async () => {
    await h.reset(false, 'draft', false, 'document')
    assert.equal(h.picker(), null)
    assert.match(document.querySelector('header').textContent, /Dashboard 1/)
    h.revise(h.items[1].artifactId, 9)
    await h.notify(h.items[1].artifactId)
    assert.equal(h.selections.at(-1).artifactId, h.items[0].artifactId)
    h.revise(h.items[0].artifactId, 3)
    await h.notify(h.items[0].artifactId)
    assert.match(document.querySelector('header').textContent, /Updated r3/)
  })
})
