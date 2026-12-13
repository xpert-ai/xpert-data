import * as React from 'react'
import { createRoot } from 'react-dom/client'
import { RemoteI18nProvider, useRemoteLocale } from '@xpert-ai/plugin-shadcn-ui/i18n'
import '@xpert-ai/plugin-shadcn-ui/style.css'
import { DashboardLayout } from './layout'
import './style.css'
import { Appearance } from './chart'
import { ChartCard } from './chart-card'
import { DataGrid } from './data-table'
import { i18n, t } from './i18n'
import type { DashboardPayload } from './protocol'

function readSnapshot(): DashboardPayload | null {
  try {
    const node = document.getElementById('dashboard-snapshot')
    const payload = JSON.parse(node?.textContent || 'null')
    node?.remove()
    if (payload?.manifest?.version === 1 && payload.snapshot?.version === 1 &&
        Array.isArray(payload.manifest.blocks) && payload.snapshot.datasets) return payload
  } catch { /* Render the localized unavailable state. */ }
  return null
}

const payload = readSnapshot()

function Dashboard() {
  useRemoteLocale(i18n)
  const [revision, redraw] = React.useReducer(n => n + 1, 0)
  React.useLayoutEffect(() => {
    const receive = (event: MessageEvent) => {
      const data = event.data
      if (event.source !== parent || data?.type !== 'live-dashboard.appearance') return
      const root = document.documentElement
      const style = document.querySelector('style[data-dashboard-theme]')
      if (!style || typeof data.rules !== 'string' || typeof data.locale !== 'string') return
      const dark = data.dark === true
      const compact = data.compact === true
      if (root.lang === data.locale && dark === root.classList.contains('dark') &&
        compact === (root.dataset.xuiDensity === 'compact') && style.textContent === data.rules) return
      style.textContent = data.rules
      root.classList.toggle('dark', dark)
      root.dataset.theme = dark ? 'dark' : 'light'
      if (compact) root.dataset.xuiDensity = 'compact'
      else delete root.dataset.xuiDensity
      i18n.setLocale(data.locale)
      redraw()
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [])
  if (!payload) return <div role="alert" className="empty">{t('missing')}</div>
  const { manifest, snapshot: { datasets } } = payload
  return <Appearance.Provider value={revision}>
    {manifest.blocks.length === 0 ? <div className="empty">{t('empty')}</div> :
      <DashboardLayout manifest={manifest} render={block => {
        if (block.type === 'chart') {
          const chart = manifest.charts.find(item => item.id === block.chartId)
          if (chart && Array.isArray(datasets[chart.dataset])) {
            const rows = datasets[chart.dataset]
            return <ChartCard key={block.id} chart={chart} rows={rows} source={datasets[chart.dataset.replace(/^__plot\./, '')] ?? rows}/>
          }
        } else {
          const table = manifest.tables.find(item => item.id === block.tableId)
          if (table && Array.isArray(datasets[table.dataset])) {
            return <section key={block.id} className="panel details" data-layout-block-id={`table:${table.id}`}>
              <header><h2>{table.title}</h2></header>
              <DataGrid title={table.title} fields={table.columns} rows={datasets[table.dataset]}/>
            </section>
          }
        }
        return <div key={block.id} className="empty">{t('missing')}</div>
      }}/>}
  </Appearance.Provider>
}

createRoot(document.getElementById('root')!).render(<RemoteI18nProvider i18n={i18n}><Dashboard/></RemoteI18nProvider>)
