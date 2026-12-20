/**
 * Runs inside the isolated document, alongside its own ECharts global. Keep the
 * function self-contained: both the remote and the validation host serialize it.
 * It must not depend on the query bridge or change saved dependency bytes.
 */
function trackChartContainers() {
  type Chart = {
    isDisposed(): boolean
    getWidth(): number
    getHeight(): number
    resize(options: { silent: boolean }): void
  }
  const page = window as Window & { echarts?: { getInstanceByDom?(el: Element): Chart | undefined } }
  const selector = '[_echarts_instance_]'
  const observed = new Set<Element>()
  const pending = new Set<Element>()
  let frame = 0
  function fit() {
    frame = 0
    for (const el of pending) {
      const chart = page.echarts?.getInstanceByDom?.(el)
      if (!el.isConnected || !chart || chart.isDisposed()) continue
      const css = getComputedStyle(el)
      const width = el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)
      const height = el.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom)
      // Hidden tabs can report 0x0. ResizeObserver reports the real size on reveal.
      if (width <= 0 || height <= 0) continue
      // An author's own observer may have already done the work this frame.
      if (Math.abs(width - chart.getWidth()) > 1 || Math.abs(height - chart.getHeight()) > 1)
        chart.resize({ silent: true })
    }
    pending.clear()
  }
  const sizes = new ResizeObserver(entries => {
    for (const { target } of entries) pending.add(target)
    if (!frame) frame = requestAnimationFrame(fit)
  })
  function sync() {
    for (const el of observed) {
      if (el.isConnected && el.matches(selector)) continue
      sizes.unobserve(el)
      observed.delete(el)
      pending.delete(el)
    }
    if (!page.echarts) return
    for (const el of Array.from(document.querySelectorAll(selector))) {
      if (observed.has(el)) continue
      observed.add(el)
      sizes.observe(el)
    }
  }
  // Charts can be created after an asynchronous query, moved, or disposed.
  const changes = new MutationObserver(sync)
  changes.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['_echarts_instance_'] })
  sync()
  window.addEventListener('pagehide', event => {
    if (event.persisted) return
    changes.disconnect()
    sizes.disconnect()
    cancelAnimationFrame(frame)
    pending.clear()
    observed.clear()
  })
}

/** Insert before authored markup, after the SDK's policy and pinned libraries.
 * The SDK has already validated the original document against its full size limit.
 * Assign synchronously before navigation, as for the inspection overlay. */
export function installChartResize(frame: HTMLIFrameElement, html: string) {
  const source = frame.srcdoc
  if (!source.endsWith(html)) throw Error('DOCUMENT_HOST_MARKUP_MISMATCH')
  frame.srcdoc = source.slice(0, -html.length) + '<script>(' + trackChartContainers.toString() + ')()</script>' + html
}
