import { createResourceCache } from './resource-cache.mjs'

/** Replay authorized immutable datasets, with no live provider/API connection. */
export async function renderThumbnail(input, browser, hostPath, renderer) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 0.5, serviceWorkers: 'block' })
  const resources = createResourceCache()
  try {
    const page = await context.newPage()
    const failures = []
    page.on('pageerror', () => failures.push('script'))
    page.on('requestfailed', () => failures.push('resource'))
    page.setDefaultTimeout(20000)
    await page.route('**/*', route => resources.route(page, route))
    page.on('response', response => { resources.capture(response); if (response.status() >= 400) failures.push('resource') })
    await page.setContent('<!doctype html><html style="--font-sans:Arial,sans-serif;--background:#fff;--foreground:#18181b;--card:#fff;--muted:#f4f4f5;--muted-foreground:#71717a;--border:#e4e4e7;--primary:#7c3aed"><body style="margin:0"><iframe sandbox="allow-scripts" style="display:block;width:100vw;height:100vh;border:0"></iframe></body></html>')
    await page.addScriptTag({ path: hostPath })
    await page.evaluate(({ input, renderer }) => {
      window.preview = { requested: [], errors: [], busy: false }
      const frame = document.querySelector('iframe')
      if (input.payload) {
        frame.srcdoc = DocumentHost.standardDashboardDocument(DocumentHost.rendererHtml(renderer, input.payload), '', input.visualTheme)
      } else {
        DocumentHost.installArtifactDocumentFramePolicy(document)
        DocumentHost.mountArtifactDocument(frame, { html: input.html, context: input.context, dependencies: input.dependencies ?? [],
          query: async request => {
            if (!input.datasets[request.bindingId]) throw Error('DOCUMENT_BINDING_DENIED')
            window.preview.requested.push(request.bindingId)
            return input.datasets[request.bindingId]
          }, onError: code => window.preview.errors.push(code), onBusy: busy => { window.preview.busy = busy } })
      }
    }, { input, renderer })
    if (input.html) await page.waitForFunction(ids => ids.every(id => window.preview.requested.includes(id)) && !window.preview.busy, input.context.bindingIds)
    await page.waitForLoadState('networkidle', { timeout: 15000 })
    const frame = page.frames().find(frame => frame !== page.mainFrame())
    if (!frame) throw Error('DOCUMENT_EMPTY_PAGE')
    await frame.waitForFunction(() => document.body?.innerText.trim().length > 0)
    await frame.evaluate(() => document.fonts.ready)
    // Chart libraries animate their first layout after data arrives.
    await page.waitForTimeout(1200)
    if (failures.length || await page.evaluate(() => window.preview.errors.length)) throw Error('DOCUMENT_PREVIEW_FAILED')
    return await page.screenshot({ type: 'jpeg', quality: 70, animations: 'disabled', scale: 'device' })
  } finally { await resources.settle(); await context.close() }
}
