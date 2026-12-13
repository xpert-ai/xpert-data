import * as React from 'react'
import { createDashboardInspector } from '../lib/inspection-host'
import { DASHBOARD_FRAME_SANDBOX } from '../lib/dashboard-download-policy'
import { dashboardComponents } from '../lib/dashboard-sources'
import { dashboardLayoutSchema, type DashboardManifest } from '../lib/dashboard.schema'
import { standardAppearance, standardDashboardDocument } from './dashboard-theme'

export type LayoutEditor = { session: string; reset: boolean }

export function StandardDashboard({ html, manifest, inspect, onInspect, onExit, layoutEditor, onLayout }: {
  html: string; manifest: DashboardManifest; inspect: boolean
  onInspect(id: string | null): void; onExit(): void
  layoutEditor?: LayoutEditor
  onLayout(layout: NonNullable<DashboardManifest['layout']>): void
}) {
  const frame = React.useRef<HTMLIFrameElement>(null)
  const host = React.useRef<ReturnType<typeof createDashboardInspector>>()
  const callbacks = React.useRef({ onInspect, onExit, onLayout })
  callbacks.current = { onInspect, onExit, onLayout }
  React.useEffect(() => {
    if (!frame.current) return
    // Renderer DOM block identities use kind:id, independent of manifest block IDs.
    const components = dashboardComponents(manifest).map(component => ({ ...component, elementId: `${component.kind}:${component.id}` }))
    const mounted = createDashboardInspector(frame.current, components, id => callbacks.current.onInspect(id), () => callbacks.current.onExit(), true)
    host.current = mounted
    mounted.setEnabled(inspect)
    const element = frame.current
    const syncAppearance = () => element.contentWindow?.postMessage(standardAppearance(manifest.visualTheme), '*')
    element.addEventListener('load', syncAppearance)
    // The sandbox can propose geometry only. Saving remains an explicit host action.
    const receiveLayout = (event: MessageEvent) => {
      if (!layoutEditor || event.source !== element.contentWindow || event.data?.type !== 'live-dashboard.layout' ||
          event.data.session !== layoutEditor.session || !Array.isArray(event.data.items) ||
          event.data.items.length !== manifest.charts.length + manifest.tables.length) return
      const result = dashboardLayoutSchema.safeParse(event.data.items)
      const ids = new Set([...manifest.charts, ...manifest.tables].map(view => view.id))
      if (result.success && result.data.every(item => ids.has(item.id)))
        callbacks.current.onLayout(result.data)
    }
    if (layoutEditor) window.addEventListener('message', receiveLayout)
    element.srcdoc = standardDashboardDocument(html, mounted.prefix, manifest.visualTheme, layoutEditor)
    const observer = new MutationObserver(syncAppearance)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class', 'lang', 'data-xui-density'] })
    return () => {
      element.removeEventListener('load', syncAppearance)
      window.removeEventListener('message', receiveLayout)
      observer.disconnect()
      mounted.dispose()
      host.current = undefined
    }
  }, [html, manifest.id, manifest.visualTheme, layoutEditor])
  React.useEffect(() => { host.current?.setEnabled(inspect) }, [inspect])
  return <iframe ref={frame} title={manifest.title} sandbox={DASHBOARD_FRAME_SANDBOX} className="h-full w-full border-0"/>
}
