// Immutable snapshot replay has a per-Binding interaction budget, independent of live I/O.
// Independent synthetic interactions use fresh mounts; production retains 60 dispatches/minute.
// Each scenario still validates initial load, its interaction sequence and host refresh.
import { createResourceCache } from './resource-cache.mjs'

export async function validateDocument(input, browser, hostPath, { timeoutMs = 55000 } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' })
  const resources = createResourceCache()
  let timer
  const validation = validateScenarios(input, context, hostPath, resources)
  try {
    // Leave time for browser/report cleanup within the host's 60-second Action budget.
    return await Promise.race([validation, new Promise(resolve => {
      timer = setTimeout(() => resolve({ ok: false, errors: ['DOCUMENT_PREFLIGHT_TIMEOUT'],
        requestedBindings: [], renderedTextLength: 0 }), timeoutMs)
    })])
  } finally {
    clearTimeout(timer)
    await context.close()
    await validation.catch(() => {}) // Closing the context cancels outstanding Playwright operations.
  }
}

async function validateScenarios(input, context, hostPath, resources) {
  const initial = await validateScenario(input, context, hostPath, resources, { type: 'refresh' })
  if (!initial.report.ok) return initial.report
  const scenarios = [
    ...Array.from({ length: input.parameters ? Math.min(initial.selectCount, 24) : 0 }, (_, index) => ({ type: 'select', index })),
    ...initial.buttonIndexes.map(index => ({ type: 'button', index }))
  ]
  const requestedBindings = new Set(initial.report.requestedBindings)
  // Bound live pages while keeping the full control/button sweep within the Action deadline.
  for (let offset = 0; offset < scenarios.length; offset += 2) {
    const results = await Promise.allSettled(scenarios.slice(offset, offset + 2).map(scenario =>
      validateInteraction(input, context, hostPath, resources, scenario)))
    // Settle both pages before closing the context, including on infrastructure errors.
    for (const result of results) {
      if (result.status === 'rejected') throw result.reason
      const { report } = result.value
      report.requestedBindings.forEach(id => requestedBindings.add(id))
      if (!report.ok) return { ...report, requestedBindings: [...requestedBindings] }
    }
  }
  return { ...initial.report, requestedBindings: [...requestedBindings] }
}

const switchError = 'DOCUMENT_SANKEY_SWITCH: Clicking a metric must activate it and recompute Sankey link values from the filtered rows.'

async function validateInteraction(input, context, hostPath, resources, scenario) {
  const result = await validateScenario(input, context, hostPath, resources, scenario)
  const target = result.unchangedMetric
  if (!result.report.ok || !target) return result

  // Different rows can cancel out on every edge. Only compare a pair from
  // one unambiguous Binding, with two distinguishable, drawable weights.
  const sources = Object.entries(input.datasets).filter(([, data]) =>
    [target.from, target.to].every(id => data.fields?.some(f => f.id === id && f.role === 'measure')))
  if (sources.length !== 1) return result
  const [id, data] = sources[0]
  const row = data.rows.find(row => {
    const a = Number(row[target.from]), b = Number(row[target.to])
    return Number.isFinite(a) && Number.isFinite(b) && a > 0 && b > 0 && a !== b
  })
  if (!row) return result

  // At most one fresh mount after the full scenario has closed. Keep the
  // original preview, refresh/restore checks and query diagnostics intact.
  if (data.rows.length > 1) {
    const datasets = { ...input.datasets, [id]: { ...data, rows: [row] } }
    const replay = await validateScenario({ ...input, datasets }, context, hostPath, resources, scenario)
    const match = replay.unchangedMetric
    if (!replay.report.ok || !match || match.id !== target.id || match.from !== target.from || match.to !== target.to) return result
  }
  return { ...result, report: { ...result.report, ok: false, errors: [switchError] } }
}

async function validateScenario(input, context, hostPath, resources, scenario) {
  const errors = []
  const addError = value => {
    const message = String(value).slice(0, 300)
    if (/DASHBOARD_DECIMAL_EXPECTED_ROWS|\brows(?: is not iterable|\.(?:map|reduce|filter|forEach) is not a function)/i.test(message)) {
      const hint = 'DOCUMENT_SUBSCRIPTION_ROWS: Check the listener before changing arithmetic. Use live.subscribe(bindingId, dataset => renderRows(dataset.rows, dataset.completeness)). A direct rows callback receives the Dataset object.'
      if (!errors.includes(hint) && errors.length < 16) errors.push(hint)
    }
    if (message.startsWith('DOCUMENT_USD_SIGN:') && errors.some(error => error.startsWith('DOCUMENT_USD_SIGN:'))) return
    if (errors.length < 16 && !errors.includes(message)) errors.push(message)
  }
  const loadedResources = new Set()
  const page = await context.newPage()
  try {
  await page.route('**/*', route => resources.route(page, route))
  page.on('requestfailed', request => addError(`DOCUMENT_RESOURCE_LOAD_FAILED: ${request.resourceType()} ${request.url().split('?')[0]} (${request.failure()?.errorText ?? 'request failed'})`))
  page.on('response', response => {
    resources.capture(response)
    if (response.status() >= 400) addError(`DOCUMENT_RESOURCE_HTTP_ERROR: ${response.status()} ${response.url().split('?')[0]}`)
    else if (response.status() < 300 || response.status() === 304) {
      for (let request = response.request(); request; request = request.redirectedFrom()) loadedResources.add(request.url().split('#')[0])
    }
  })
  page.on('pageerror', error => addError(error.message))
  page.on('console', message => { if (message.type() === 'error') addError(message.text()) })
  await page.setContent('<!doctype html><html><head></head><body><iframe style="width:100%;height:850px"></iframe></body></html>')
  await page.addScriptTag({ path: hostPath })
  if (scenario.type === 'refresh') {
    const decimalIds = Object.values(input.datasets).flatMap(dataset =>
      (dataset.fields ?? []).filter(field => field.logicalType === 'decimal' && field.role === 'measure').map(field => field.id))
    if (decimalIds.length || input.html.includes('subscribe')) {
      const diagnostics = await page.evaluate(({ html, decimalIds, newDocument }) =>
        DocumentHost.inlineDiagnostics(html, decimalIds, newDocument), { html: input.html, decimalIds, newDocument: input.newDocument })
      diagnostics.forEach(addError)
    }
  }
  await page.evaluate(input => {
    window.validation = { errors: [], requestedBindings: [], controlsByBinding: {} }
    const initialized = new Set()
    DocumentHost.installArtifactDocumentFramePolicy(document)
    window.documentHost = DocumentHost.mountArtifactDocument(document.querySelector('iframe'), {
      html: input.html, context: input.context, dependencies: input.dependencies ?? [],
      query: async request => {
        window.validation.requestedBindings.push(request.bindingId)
        if (!input.datasets[request.bindingId]) {
          window.validation.errors.push('DOCUMENT_BINDING_DENIED')
          throw Error('DOCUMENT_BINDING_DENIED')
        }
        // The document SDK sends page-wide controls; the backend selects parameters per Binding.
        const allParameters = input.parameters ? Object.values(input.parameters).flat() : undefined
        const parameters = input.parameters?.[request.bindingId]
        const defaults = input.context.defaults
        if (!initialized.has(request.bindingId) && (Object.keys(request.controls).length !== Object.keys(defaults).length || Object.entries(defaults).some(([key, value]) => request.controls[key] !== value))) {
          window.validation.errors.push('DOCUMENT_INITIAL_CONTROLS_MISMATCH: initial query controls must match saved controls.defaultValue, including null')
          throw Error('DOCUMENT_INITIAL_CONTROLS_MISMATCH')
        }
        if (allParameters && (!parameters || Object.keys(request.controls).some(key => !allParameters.some(parameter => parameter.controlId === key)) || parameters.some(parameter => {
          // Match platform resolveAnalyticsParameters: missing values use the Binding default,
          // optional null bypasses the scalar allowlist, and only this Binding is evaluated.
          const value = Object.hasOwn(request.controls, parameter.controlId) ? request.controls[parameter.controlId] : parameter.defaultValue
          if (value == null) return parameter.required
          const valid = parameter.type === 'date'
            ? typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
            : typeof value === parameter.type && (typeof value !== 'number' || Number.isFinite(value))
          return !valid || parameter.allowedValues && !parameter.allowedValues.includes(value)
        }))) {
          window.validation.errors.push('DOCUMENT_CONTROL_VALUE_INVALID: select values must match Binding parameter types and allowedValues; fixed enums must not use Dataset fields as options')
          throw Error('DOCUMENT_CONTROL_VALUE_INVALID')
        }
        initialized.add(request.bindingId)
        window.validation.controlsByBinding[request.bindingId] = { ...request.controls }
        return input.datasets[request.bindingId]
      }, onError: code => window.validation.errors.push(code)
    })
  }, input)
  await page.waitForFunction(() => window.validation.requestedBindings.length || window.validation.errors.length, null, { timeout: 15000 }).catch(() => addError('DOCUMENT_INITIAL_QUERY_MISSING'))
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => addError('DOCUMENT_RESOURCE_LOAD_TIMEOUT'))
  await page.waitForTimeout(500)
  await page.waitForFunction(ids => ids.every(id => window.validation.requestedBindings.includes(id)),
    input.context.bindingIds, { timeout: 2000 }).catch(() => {})
  const initiallyRequested = await page.evaluate(() => window.validation.requestedBindings)
  for (const id of input.context.bindingIds) {
    if (!initiallyRequested.includes(id)) addError(`DOCUMENT_INITIAL_BINDING_MISSING: ${id}. Subscribe and query every saved Binding on initial load.`)
  }
  const frame = page.frames().find(frame => frame !== page.mainFrame())
  if (frame) {
    const resources = await frame.locator('script[src], link[rel~="stylesheet"][href]').evaluateAll(elements => elements.map(element =>
      element instanceof HTMLScriptElement ? element.src : element.href))
    for (const url of resources) if (/^https?:/.test(url) && !loadedResources.has(url.split('#')[0]))
      addError(`DOCUMENT_RESOURCE_NOT_LOADED: ${url.split('?')[0]}. Network resources must load successfully before saving. Check the URL and connectivity, then retry.`)
  }
  // A Set of interaction candidates alone hides duplicate UI values. Check the
  // actual menu after rendering, selection changes and refresh, before deduping.
  const checkOptions = async () => {
    if (!frame || !input.parameters) return
    const repeated = await frame.locator('select[data-dashboard-control]').evaluateAll(selects =>
      selects.filter(select => {
        const values = Array.from(select.options).filter(option => !option.matches(':disabled')).map(option => option.value)
        return new Set(values).size !== values.length
      }).map(select => select.getAttribute('data-dashboard-control')))
    for (const id of repeated) addError(`DOCUMENT_SELECT_OPTIONS_DUPLICATE: ${id}. Use one option owner. With live.bindSelect start with an empty select and never add options, assign value or attach another change handler. For a custom select remove bindSelect and deduplicate by typed value.`)
  }
  await checkOptions()
  const buttonIndexes = new Set()
  if (frame && scenario.type === 'refresh') {
    await checkChartWidths(page, frame, addError)
    const count = Math.min(await frame.locator('button').count(), 12)
    for (let i = 0; i < count; i++) buttonIndexes.add(i)
    await checkSankeyPlan(frame, input, buttonIndexes, addError)
    await checkPresentation(frame, input.newDocument, addError)
  }
  // Exercise bounded native selects against the saved parameter contract; data remains the real default preview.
  // This detects invalid filter wiring, not the upstream effect of a filter or arbitrary custom controls.
  if (frame && input.parameters && scenario.type === 'select') {
    const selects = frame.locator('select')
    if (scenario.index >= await selects.count()) addError('DOCUMENT_SELECT_INTERACTION_FAILED')
    for (let index = scenario.index; index < Math.min(await selects.count(), scenario.index + 1); index++) {
      const select = selects.nth(index)
      if (!(await select.isVisible()) || !(await select.isEnabled())) continue
      const original = await select.inputValue()
      const values = await select.locator('option').evaluateAll(options => options.filter(option => !option.matches(':disabled')).map(option => option.value))
      const alternatives = [...new Set(values)].filter(value => value !== original).slice(0, 3)
      const controlId = await select.getAttribute('data-dashboard-control')
      const presentationOnly = await select.getAttribute('data-dashboard-presentation') !== null
      const declared = Object.values(input.parameters).flat()
      if (controlId && (presentationOnly || !declared.some(parameter => parameter.controlId === controlId))) {
        addError('DOCUMENT_SELECT_BINDING_INVALID: data-dashboard-control must name a declared control and cannot also be presentation-only')
        continue
      }
      if (!controlId && !presentationOnly && declared.length) {
        addError('DOCUMENT_SELECT_BINDING_REQUIRED: mark a data select with data-dashboard-control="<controlId>"; mark a purely visual selector with data-dashboard-presentation. Do not guess from labels.')
        continue
      }
      if (controlId && !values.length) {
        addError(`DOCUMENT_SELECT_OPTIONS_MISSING: ${controlId} has no enabled options. Populate the data select from verified values before interaction, or disable it when no choices are available.`)
        continue
      }
      // A nullable "All" choice by itself used to skip the interaction check entirely.
      // Preserve empty datasets and single-valued enums with a concrete default.
      if (controlId && !alternatives.length && input.context.defaults[controlId] === null &&
          Object.entries(input.parameters).some(([id, parameters]) =>
            parameters.some(parameter => parameter.controlId === controlId) && input.datasets[id]?.rows?.length)) {
        addError(`DOCUMENT_SELECT_OPTIONS_MISSING: ${controlId} only offers its null default despite nonempty data. Populate alternatives from verified dimension values. A parameter alone does not add a field to aggregate rows. Include the dimension in the preview output or use a separate options query.`)
        continue
      }
      if (!alternatives.length) continue
      for (const value of [...alternatives, original]) {
        const before = await page.evaluate(() => window.validation.controlsByBinding)
        await select.selectOption(value, { timeout: 1000 }).catch(() => addError(value === original ? 'DOCUMENT_SELECT_RESTORE_FAILED' : 'DOCUMENT_SELECT_INTERACTION_FAILED'))
        await page.waitForTimeout(150)
        if (controlId) await page.waitForFunction(({ before, controlId, parameters }) =>
          Object.entries(window.validation.controlsByBinding).some(([id, controls]) =>
            parameters[id]?.some(parameter => parameter.controlId === controlId) && controls[controlId] !== before[id]?.[controlId]),
        { before, controlId, parameters: input.parameters }, { timeout: 1000 }).catch(() => addError(`DOCUMENT_CONTROL_QUERY_MISSING: ${controlId} changed in the page without querying its Binding. Call live.query for every affected Binding; local row filtering is not a data refresh.`))
        // Allow asynchronous panel handlers to propagate a shared value before reporting a stale panel.
        await page.waitForFunction(({ before, parameters }) => {
          const after = window.validation.controlsByBinding
          return Object.entries(after).every(([bindingId, controls]) => (parameters[bindingId] ?? []).every(parameter => {
            const key = parameter.controlId, selected = controls[key]
            return selected === before[bindingId]?.[key] || Object.entries(parameters).every(([id, entries]) =>
              !entries.some(entry => entry.controlId === key) || after[id]?.[key] === selected)
          }))
        }, { before, parameters: input.parameters }, { timeout: 1000 }).catch(() => {})
        await checkOptions()
        const after = await page.evaluate(() => window.validation.controlsByBinding)
        // A shared control ID denotes one page-wide value. Independent filters need distinct IDs.
        for (const [bindingId, controls] of Object.entries(after)) {
          for (const parameter of input.parameters[bindingId] ?? []) {
            const key = parameter.controlId, selected = controls[key]
            if (selected === before[bindingId]?.[key]) continue
            const missing = Object.entries(input.parameters).filter(([id, parameters]) =>
              parameters.some(parameter => parameter.controlId === key) && after[id]?.[key] !== selected
            ).map(([id]) => id)
            if (missing.length) addError(`DOCUMENT_SHARED_CONTROL_NOT_PROPAGATED: ${key} must query affected Bindings: ${missing.join(', ')}. bindSelect updates one Binding; use a custom select to query every affected Binding.`)
          }
        }
      }
    }
    await page.waitForTimeout(150)
  }
  // Page buttons are untrusted executable UI too. Exercise a bounded set inside
  // the isolated preview; do not guess which button is refresh from its label.
  let probe
  if (frame && scenario.type === 'button') {
    probe = await metricProbe(frame, scenario.index)
    await exerciseButtonPath(frame, page, scenario.index, addError)
    if (probe) {
      await checkMetricChange(frame, probe, false, addError)
      await checkPresentation(frame, input.newDocument, addError)
    }
  }
  // Exercise the same refresh event as the Workbench. A renderer that fails on its
  // second Dataset must not pass merely because the first query painted a page.
  await page.evaluate(() => window.documentHost.refresh())
  await page.waitForTimeout(300)
  await checkOptions()
  if (frame && (probe || scenario.type !== 'button')) await checkPresentation(frame, input.newDocument, addError)
  if (probe) {
    await checkMetricChange(frame, probe, true, addError)
    if (!errors.length) await restoreMetric(frame, page, probe, addError)
  }
  const state = await page.evaluate(() => window.validation)
  state.errors.forEach(addError)
  const renderedTextLength = frame ? (await frame.locator('body').innerText()).trim().length : 0
  if (!renderedTextLength) addError('DOCUMENT_EMPTY_PAGE')
  if (!state.requestedBindings.length) addError('DOCUMENT_INITIAL_QUERY_MISSING')
  await resources.settle()
  return {
    report: { ok: !errors.length, errors, requestedBindings: [...new Set(state.requestedBindings)], renderedTextLength },
    unchangedMetric: probe?.chart.count && probe.changedWeights === probe.chart.weights
      ? { id: probe.chart.id, from: probe.active.metric, to: probe.metric } : null,
    selectCount: frame ? await frame.locator('select').count() : 0,
    buttonIndexes: [...buttonIndexes]
  }
  } finally { await page.close() }
}

// Resize the iframe itself, as the Workbench does. A viewport-only check misses
// pages that cache their initial canvas size or overflow a narrow grid column.
async function checkChartWidths(page, frame, addError) {
  const charts = frame.locator('[_echarts_instance_]')
  if (!await charts.count()) return
  const initial = await page.evaluate(() => document.querySelector('iframe').style.width)
  for (const width of ['640px', initial]) {
    await page.evaluate(value => { document.querySelector('iframe').style.width = value }, width)
    // Let layout, ResizeObserver and batched chart.resize() run. Allow a short
    // transition or debounce, but keep this probe within the existing Action budget.
    for (let attempt = 0; attempt < 6; attempt++) {
      await page.waitForTimeout(100)
      const problems = await charts.evaluateAll(elements => elements.flatMap((el, index) => {
        const chart = window.echarts?.getInstanceByDom?.(el)
        if (!chart || chart.isDisposed() || !el.clientWidth || !el.clientHeight) return []
        const css = getComputedStyle(el)
        if (css.visibility === 'hidden') return []
        const expected = el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)
        const rendered = chart.getWidth()
        const name = el.id || 'chart ' + (index + 1)
        if (Math.abs(rendered - expected) > 2)
          return [name + ' renders at ' + rendered + 'px inside ' + expected + 'px']
        const rect = el.getBoundingClientRect()
        // A fixed or min-content sized chart may grow together with its parent.
        // Allow intentionally scrollable panels that do not widen the page.
        if (rect.right > innerWidth + 2 && rect.left < innerWidth && document.documentElement.scrollWidth > innerWidth + 2)
          return [name + ' exceeds the ' + innerWidth + 'px frame']
        return []
      }))
      if (!problems.length) break
      if (attempt === 5) for (const problem of problems)
        addError('DOCUMENT_CHART_RESIZE: ' + problem + '. Give the chart width:100% and a positive height, set min-width:0 on flex/grid items, and let ECharts resize to its container. Remove fixed pixel widths.')
    }
  }
}

// Measure the option ECharts actually renders. Never put labels, query rows
// or link values in a validation error. Sort by endpoint so reordering the
// same links or changing a button style cannot simulate a metric change.
async function sankeyState(frame) {
  const charts = frame.locator('[_echarts_instance_]')
  if (!await charts.count()) return []
  return charts.evaluateAll(elements => {
    const buttons = Array.from(document.querySelectorAll('button'))
    return elements.flatMap(el => {
      const chart = window.echarts?.getInstanceByDom?.(el)
      const series = chart?.getOption?.()?.series?.filter(s => s.type === 'sankey')
      if (!series?.length) return []
      const metrics = el.dataset.dashboardMetrics?.split(',').map(id => id.trim()) ?? []
      const controls = buttons.flatMap((button, index) => {
        if (!button.hasAttribute('data-dashboard-metric') || button.getAttribute('aria-controls') !== el.id) return []
        return [{ index, metric: button.dataset.dashboardMetric, pressed: button.getAttribute('aria-pressed'),
          visible: !!button.offsetWidth && !!button.offsetHeight && getComputedStyle(button).visibility === 'visible' }]
      })
      const links = series.flatMap(s => (s.links ?? s.edges ?? []).map(link =>
        [link.source, link.target, Number(link.value)]))
      // Only inspect the exact-value convention when the author uses it.
      // A terminal node has no outgoing links but still needs a tooltip total.
      const missingExact = metrics.length && series.some(s => {
        const connected = new Set((s.links ?? s.edges ?? []).flatMap(link => [link.source, link.target]))
        return (s.data ?? s.nodes ?? []).some(node => node && typeof node === 'object' &&
          Object.hasOwn(node, 'exact') && node.exact == null && connected.has(node.name))
      })
      return [{ id: el.id, metrics, controls, missingExact, weights: JSON.stringify(links.sort()), count: links.length }]
    })
  })
}

// Check the rendered document inside the existing sandbox. No captions, amounts
// or tooltip HTML leave the iframe. Older drafts opt in via the flow marker.
async function checkPresentation(frame, newDocument, addError) {
  if (!newDocument && !await frame.locator('[_echarts_instance_]').count()) return
  const issues = await frame.evaluate(isNew => {
    // innerText separates lines with newlines and table cells with tabs.
    // Allow spaces (including NBSP) within one amount, never across those boundaries.
    const badSign = text => /\$\p{Zs}*[-−]\p{Zs}*\d/u.test(text)
    const issues = { sign: (isNew || !!document.querySelector('[data-dashboard-flow]')) && badSign(document.body.innerText), identity: false, gradient: false }
    const isKey = value => {
      if (typeof value !== 'string' || !value.startsWith('[')) return false
      try {
        const key = JSON.parse(value)
        return Array.isArray(key) && key.length === 2 && typeof key[0] === 'string'
      } catch { return false }
    }
    for (const el of document.querySelectorAll('[_echarts_instance_]')) {
      const expectGradient = el.dataset.dashboardFlow === 'gradient'
      if (!isNew && !expectGradient) continue
      const chart = window.echarts?.getInstanceByDom?.(el)
      const model = chart?.getModel?.()
      const tooltip = model?.getComponent('tooltip')
      for (const series of model?.getSeriesByType('sankey') ?? []) {
        const edges = series.getData('edge')
        if (expectGradient || series.get(['lineStyle', 'color']) === 'gradient') {
          // Levels and individual links override series.lineStyle. The final
          // graphic fill also catches gradients with identical endpoint colors.
          edges.eachItemGraphicEl(edge => {
            const stops = edge.style.fill?.colorStops ?? []
            const colors = new Set(stops.map(stop => String(window.echarts.color.parse(stop.color) ?? stop.color)))
            if (colors.size < 2) issues.gradient = true
          })
        }
        if (!tooltip || tooltip.get('show') === false) continue
        for (const type of ['node','edge']) {
          const data = series.getData(type)
          // Sample both ends, including terminal nodes, without sweeping huge graphs.
          const count = data.count(), sample = Math.min(count, 16)
          for (let i = 0; i < sample; i++) {
            const index = Math.round(i * (count - 1) / Math.max(1, sample - 1))
            const item = data.getItemModel(index)
            if (item.get(['tooltip','show']) === false) continue
            const formatter = item.get(['tooltip','formatter']) ?? tooltip.get('formatter')
            const params = series.getDataParams(index, type)
            const keys = (type === 'node' ? [params.name] : [params.data.source, params.data.target]).filter(isKey)
            // Use actual series data, not guessed dataset IDs or source text.
            // Skip custom async / DOM renderers we cannot inspect reliably.
            if (typeof formatter === 'function' && formatter.length > 1) continue
            let output
            try {
              output = typeof formatter === 'function' ? formatter(params)
                : typeof formatter === 'string' ? window.echarts.format.formatTpl(formatter, params) : keys.join(' ')
            } catch {
              // A custom formatter may require additional runtime context.
              continue
            }
            if (typeof output !== 'string') continue
            const template = document.createElement('template')
            template.innerHTML = output
            const text = template.content.textContent
            if (keys.some(key => text.includes(key) || output.includes(key))) issues.identity = true
            if (badSign(text)) {
              // Detached HTML tooltip textContent omits line and cell separators.
              for (const block of template.content.querySelectorAll('br, div, p, li, tr, td, th')) {
                block.before('\n')
                block.after('\n')
              }
              if (badSign(template.content.textContent)) issues.sign = true
            }
          }
        }
      }
    }
    return issues
  }, !!newDocument)
  if (issues.identity) addError('DOCUMENT_SANKEY_TOOLTIP_ID: Show node and edge captions in the tooltip. Keep serialized IDs for joins only.')
  if (issues.gradient) addError('DOCUMENT_SANKEY_GRADIENT: Expected distinct gradient stops. Use different node colors and remove level/link colors overriding the series gradient.')
  if (issues.sign) addError('DOCUMENT_USD_SIGN: Display negative USD as -$1.23. Use DashboardDecimal.usd(exact) without adding another dollar sign.')
}

async function checkSankeyPlan(frame, input, buttonIndexes, addError) {
  const datasets = Object.values(input.datasets)
  const fields = datasets.flatMap(dataset => (dataset.fields ?? []).filter(f => f.role === 'measure').map(f => f.id))
  // Additional output measures can be KPI-only. Require an explicit choice
  // for a new, unambiguous multi-measure source, never infer switch labels.
  const requirePlan = input.newDocument && datasets.length === 1 && fields.length > 1
  for (const { id, metrics, controls, missingExact } of await sankeyState(frame)) {
    if (missingExact) addError('DOCUMENT_SANKEY_NODE_TOTAL: A connected node has no exact amount. Group original rows by each dimension separately, including the final layer, and sum the active measure for every node tooltip.')
    if (!metrics.length && !requirePlan && !controls.length) continue
    if (!metrics.length || new Set(metrics).size !== metrics.length || metrics.some(m => !fields.includes(m))) {
      addError('DOCUMENT_SANKEY_METRICS: Set data-dashboard-metrics on the ECharts container to all requested comma-separated measure IDs. Use a single ID for a fixed measure only.')
      continue
    }
    if (metrics.length === 1 && !controls.length) continue
    if (!id || controls.length !== metrics.length || controls.filter(b => b.pressed === 'true').length !== 1 ||
        metrics.some(m => !controls.some(b => b.metric === m && b.visible && ['true','false'].includes(b.pressed)))) {
      addError('DOCUMENT_SANKEY_CONTROLS: Provide one visible button per metric with data-dashboard-metric, aria-controls pointing at the chart ID and exactly one aria-pressed="true".')
    } else {
      for (const control of controls) buttonIndexes.add(control.index)
    }
  }
  if (buttonIndexes.size > 24) addError('DOCUMENT_BUTTON_PATH_LIMIT')
}

async function metricProbe(frame, index) {
  for (const chart of await sankeyState(frame)) {
    const button = chart.controls.find(b => b.index === index)
    const active = chart.controls.find(b => b.pressed === 'true')
    if (!active || button?.pressed !== 'false') continue
    return { chart, active, metric: button.metric }
  }
}

async function checkMetricChange(frame, probe, refreshed, addError) {
  const { chart, metric } = probe
  const current = (await sankeyState(frame)).find(item => item.id === chart.id)
  const selected = current?.controls.filter(b => b.pressed === 'true')
  if (current?.missingExact) addError('DOCUMENT_SANKEY_NODE_TOTAL: Recompute each node amount for the active measure, including the final layer.')
  if (selected?.length !== 1 || selected[0].metric !== metric || !selected[0].visible ||
      (chart.count && !current.count) ||
      (refreshed && current.weights !== probe.changedWeights)) {
    addError(refreshed
      ? 'DOCUMENT_SANKEY_REFRESH: Keep the selected measure and its link weights on toolbar refresh.'
      : switchError)
  }
  if (!refreshed) probe.changedWeights = current?.weights
}

async function restoreMetric(frame, page, { chart, active }, addError) {
  const current = (await sankeyState(frame)).find(item => item.id === chart.id)
  const button = current?.controls.find(b => b.metric === active.metric)
  if (button) {
    await frame.locator('button').nth(button.index).click({ timeout: 1000 }).catch(() => addError('DOCUMENT_BUTTON_INTERACTION_FAILED'))
    await page.waitForTimeout(200)
    const restored = (await sankeyState(frame)).find(item => item.id === chart.id)
    const selected = restored?.controls.filter(b => b.pressed === 'true')
    if (restored?.weights === chart.weights && selected?.length === 1 && selected[0].metric === active.metric) return
  }
  addError('DOCUMENT_SANKEY_RESTORE: Clicking the original metric must restore its selection and link values.')
}

async function actionableButtons(frame) {
  const buttons = (await frame.locator('button').elementHandles()).slice(0, 12)
  const actionable = []
  for (const button of buttons)
    if (await button.isVisible() && await button.isEnabled()) actionable.push(button)
  return actionable
}

async function exerciseButtonPath(frame, page, index, addError) {
  const root = (await frame.locator('button').elementHandles())[index]
  if (!root) { addError(`DOCUMENT_BUTTON_INTERACTION_FAILED: index=${index} reason="button not found"`); return }
  const pending = [root], clicked = []
  while (pending.length) {
    const button = pending.shift()
    const buttonIndex = await buttonIndexInFrame(frame, button)
    const details = await describeButton(button, buttonIndex)
    let visible, enabled
    try {
      visible = await button.isVisible()
      enabled = await button.isEnabled()
    } catch (error) {
      addError(buttonInteractionError(buttonIndex, details, error))
      continue
    }
    if (!visible || !enabled ||
        await button.evaluate((element, previous) => previous.includes(element), clicked)) continue
    if (clicked.length >= 12) { addError('DOCUMENT_BUTTON_PATH_LIMIT'); return }
    const before = await actionableButtons(frame)
    try {
      await button.click({ timeout: 1000 })
    } catch (error) {
      // Keep the stable error code for existing consumers, and append enough
      // DOM context to identify the exact control that could not be exercised.
      addError(buttonInteractionError(buttonIndex, details, error))
    }
    clicked.push(button)
    await page.waitForTimeout(200)
    // Follow newly inserted, revealed or enabled controls in this same document.
    // Compare DOM identity, not labels or indexes that can shift after a click.
    for (const next of await actionableButtons(frame))
      if (!await next.evaluate((element, previous) => previous.includes(element), before)) pending.push(next)
  }
}

async function buttonIndexInFrame(frame, button) {
  const buttons = await frame.locator('button').elementHandles()
  return buttons.indexOf(button)
}

async function describeButton(button, index) {
  try {
    return await button.evaluate((element, buttonIndex) => {
      const rect = element.getBoundingClientRect()
      const hit = rect.width && rect.height
        ? element.ownerDocument.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
        : null
      const compact = value => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 180)
      return {
        index: buttonIndex,
        text: compact(element.textContent),
        id: compact(element.id),
        type: compact(element.getAttribute('type') || element.tagName.toLowerCase()),
        disabled: Boolean(element.disabled || element.getAttribute('aria-disabled') === 'true'),
        ariaLabel: compact(element.getAttribute('aria-label')),
        title: compact(element.getAttribute('title')),
        selector: element.id ? `button#${compact(element.id)}` : `button:nth-of-type(${buttonIndex + 1})`,
        hit: hit && hit !== element ? compact(hit.outerHTML) : '',
        outerHTML: compact(element.outerHTML)
      }
    }, index)
  } catch (error) {
    return { index, text: '', id: '', type: 'button', disabled: false, ariaLabel: '', title: '', selector: `button:nth-of-type(${index + 1})`, hit: '', outerHTML: `unavailable: ${error instanceof Error ? error.message : String(error)}` }
  }
}

function buttonInteractionError(index, details, error) {
  const reason = error instanceof Error ? error.message : String(error)
  const compact = (value, limit) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, limit)
  const format = (value, limit) => JSON.stringify(compact(value, limit))
  // reportSchema intentionally bounds each error to 300 chars. Keep the
  // diagnostic fields in a deterministic order so the useful context survives
  // that transport limit instead of being truncated after the error code.
  return `DOCUMENT_BUTTON_INTERACTION_FAILED: index=${index} text=${format(details.text, 32)} id=${format(details.id, 24)} type=${format(details.type, 16)} disabled=${details.disabled} reason=${format(reason, 72)} hit=${format(details.hit, 48)} outerHTML=${format(details.outerHTML, 64)}`.slice(0, 300)
}
