import { chartOption } from './charts.mjs'
import { renderData, resizeFrozenColumns } from './data.mjs'
import { mountControl, mountLayout } from './controls.mjs'
import { el, words, simpleTable } from './ui.mjs'
const chartKinds = new Set([
  'trend-comparison',
  'combo-chart',
  'percent-stacked',
  'waterfall',
  'pareto',
  'histogram',
  'box-plot',
  'small-multiples',
  'treemap',
  'sunburst',
  'sankey',
  'calendar-heatmap',
  'bullet',
  'dumbbell',
  'multi-series',
  'donut',
  'scatter-bubble',
  'matrix-heatmap',
  'funnel',
  'radar'
])
const filterKinds = new Set([
  'date-range',
  'option-filter',
  'keyword-filter',
  'number-range',
  'segmented-filter',
  'toggle-filter'
])
const layoutKinds = new Set([
  'content-panel',
  'tabbed-panel',
  'collapsible-panel',
  'analysis-note'
])
/** Each instance owns its view state. The parent owns queries, completeness and SDK lifecycle. */
export function mount(root, config) {
  if (!(root instanceof HTMLElement))
    throw Error('A component root element is required')
  const c = { ...config, options: { ...config.options } },
    kind = c.kind,
    t = words[c.locale] ?? words['zh-Hans'],
    state = {}
  let rows = [],
    chart,
    disposed = false,
    observer
  root.classList.add('xp-component')
  root.dataset.component = kind
  root.replaceChildren()
  const heading = el('header')
  heading.append(el('h2', c.title ?? kind))
  if (c.description) heading.append(el('p', c.description, 'xp-muted'))
  const status = el('p', undefined, 'xp-status')
  status.setAttribute('role', 'status')
  status.setAttribute('aria-live', 'polite')
  const body = el('div')
  root.append(heading, status, body)
  const colors = () => {
    const s = getComputedStyle(root)
    return Array.from(
      { length: 6 },
      (_, i) =>
        s.getPropertyValue('--chart-' + (i + 1)).trim() ||
        ['#2563eb', '#0d9488', '#8b5cf6', '#e05b6d', '#d69a39', '#65858f'][i]
    )
  }
  function fail(error) {
    chart?.dispose()
    chart = undefined
    body.replaceChildren()
    root.dataset.state = 'error'
    status.setAttribute('role', 'alert')
    status.textContent = `${t.error}: ${
      error instanceof Error ? error.message : String(error)
    }`
  }
  function render() {
    if (disposed) return
    try {
      if (filterKinds.has(kind) || layoutKinds.has(kind)) return
      if (!rows.length) {
        chart?.dispose()
        chart = undefined
        body.replaceChildren()
        status.textContent = t.empty
        root.dataset.state = 'empty'
        return
      }
      for (const key of c.requiredFields ?? [])
        if (rows.some((r) => !Object.hasOwn(r, c.fields?.[key] ?? key)))
          throw Error(`Missing field: ${c.fields?.[key] ?? key}`)
      status.setAttribute('role', 'status')
      status.textContent = `${t.returned}: ${rows.length}`
      root.dataset.state = 'ready'
      if (chartKinds.has(kind)) {
        if (!globalThis.echarts)
          throw Error('This chart requires the host ECharts library')
        if (!chart) {
          body.replaceChildren()
          const canvas = el('div', undefined, 'xp-chart')
          canvas.setAttribute('role', 'img')
          canvas.setAttribute('aria-label', c.title ?? kind)
          body.append(canvas)
          chart = globalThis.echarts.init(canvas, null, { renderer: 'svg' })
          observer ??= new ResizeObserver(() => chart?.resize())
          observer.observe(root)
        }
        const ink = getComputedStyle(root).getPropertyValue('--xp-ink').trim()
        c.options.textColor = ink || '#475569'
        c.options.fontFamily = getComputedStyle(root).fontFamily
        chart.setOption(chartOption(kind, rows, c, colors()), {
          notMerge: true
        })
        body.querySelector('details')?.remove()
        const details = el('details'),
          wrap = el('div', undefined, 'xp-scroll')
        details.append(el('summary', `${t.details} (${rows.length})`))
        wrap.append(
          simpleTable(
            rows,
            Object.entries(c.fields ?? {}).map(([role, key]) => ({
              key,
              label: c.options.labels?.[role] ?? key
            }))
          )
        )
        details.append(wrap)
        body.append(details)
      } else {
        const active = root.contains(document.activeElement)
            ? document.activeElement
            : null,
          focus = active?.dataset.focus,
          start = active?.selectionStart
        // Keep action identities stable across sorting/paging; only update their handlers.
        // The HTML preflight follows newly introduced buttons and must not see a redraw
        // as an endless chain of new actions.
        const previous = new Map(
            [...body.querySelectorAll('button[data-component-button]')].map(
              (b) => [b.dataset.componentButton, b]
            )
          ),
          next = el('div')
        renderData(next, kind, rows, c, state, render, t)
        for (const replacement of next.querySelectorAll(
          'button[data-component-button]'
        )) {
          const old = previous.get(replacement.dataset.componentButton)
          if (!old) continue
          previous.delete(replacement.dataset.componentButton)
          for (const attr of [...old.attributes]) old.removeAttribute(attr.name)
          for (const attr of replacement.attributes)
            old.setAttribute(attr.name, attr.value)
          old.replaceChildren(...replacement.childNodes)
          old.onclick = replacement.onclick
          replacement.replaceWith(old)
        }
        body.replaceChildren(...next.childNodes)
        resizeFrozenColumns(root)
        body
          .querySelectorAll('select')
          .forEach((select) => (select.dataset.dashboardPresentation = ''))
        if (kind === 'detail-table') {
          observer ??= new ResizeObserver(() => resizeFrozenColumns(root))
          observer.observe(root)
        }
        if (focus) {
          const next = [...root.querySelectorAll('[data-focus]')].find(
            (e) => e.dataset.focus === focus
          )
          next?.focus()
          if (next?.type === 'search' && start !== null)
            next.setSelectionRange(start, start)
        }
      }
    } catch (error) {
      fail(error)
    }
  }
  if (filterKinds.has(kind) || layoutKinds.has(kind)) {
    try {
      if (filterKinds.has(kind)) mountControl(body, kind, c, t)
      else mountLayout(body, kind, c, t)
      root.dataset.state = 'ready'
    } catch (e) {
      fail(e)
    }
  } else {
    status.textContent = t.loading
    root.dataset.state = 'loading'
  }
  return {
    update(next, { complete = true } = {}) {
      if (disposed) return
      if (
        !Array.isArray(next) ||
        next.some((r) => !r || typeof r !== 'object' || Array.isArray(r))
      ) {
        fail(Error('Rows must be objects'))
        return
      }
      if (!complete) {
        fail(
          Error(
            'Incomplete query result; refine the query before calculating totals'
          )
        )
        return
      }
      rows = next.slice()
      render()
    },
    setState(next, message) {
      if (disposed) return
      if (next === 'error') {
        fail(Error(message ?? t.error))
        return
      }
      if (next === 'loading') {
        chart?.dispose()
        chart = undefined
        body.replaceChildren()
        status.textContent = t.loading
        root.dataset.state = 'loading'
      } else if (next === 'empty') {
        rows = []
        render()
      }
    },
    resize() {
      chart?.resize()
      resizeFrozenColumns(root)
    },
    destroy() {
      if (disposed) return
      disposed = true
      observer?.disconnect()
      chart?.dispose()
      root.replaceChildren()
      root.removeAttribute('data-state')
    },
    getState() {
      return { kind, state: root.dataset.state, rowCount: rows.length }
    }
  }
}
