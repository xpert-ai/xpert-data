import * as React from 'react'
import { Button, RefreshCw } from '@xpert-ai/plugin-shadcn-ui'
import { libraryDataSchema, libraryQuerySchema, type LibraryPage, type LibraryData } from '../lib/library.schema'
import { requestHost, startBridge } from './bridge'
import { messages } from './i18n'
import { DataLibrary } from './library-data'
import { openLibrary } from './library-gateway'
import { ExploreView } from './explore-view'
import { ResourceLibrary } from './resource-library'
import { LibraryContextRevision } from './library-context'
import { ReadOnlyExamples } from './read-only-examples'

const readOnlyData: LibraryData = { canEdit: false, sources: [], datasets: [], hasMore: false, page: 1 }

export function LibraryApp({ page, readOnly = false }: { page: LibraryPage; readOnly?: boolean }) {
  const [t, setT] = React.useState(() => messages('en-US')), [data, setData] = React.useState<LibraryData>()
  const [parameters, setParameters] = React.useState<NonNullable<ReturnType<typeof libraryQuerySchema.parse>['parameters']>>({})
  const [busy, setBusy] = React.useState(true), [error, setError] = React.useState(''), [scope, setScope] = React.useState(0)
  const sequence = React.useRef(0), queryKey = React.useRef(''), generation = React.useRef(0), activeRun = React.useRef(0)
  const dataReady = React.useRef(false), loadingData = React.useRef(false)
  const [contextRevision, setContextRevision] = React.useState(0), resumeContext = React.useRef(false)
  async function load(nextPage = 1) {
    const current = ++sequence.current
    if (readOnly) {
      if (current === sequence.current) {
        dataReady.current = true
        setData(readOnlyData)
      }
      return
    }
    loadingData.current = true
    try {
      const result = libraryDataSchema.parse(await requestHost('requestData', { query: { page: nextPage, pageSize: 30 } })).meta
      if (current === sequence.current) {
        dataReady.current = true
        setData(previous => ({ ...result, datasets: nextPage === 1 ? result.datasets : [...(previous?.datasets ?? []), ...result.datasets] }))
      }
    } finally { if (current === sequence.current) loadingData.current = false }
  }
  async function run(work: () => Promise<void>) {
    const scope = generation.current, runId = ++activeRun.current
    const current = () => generation.current === scope && activeRun.current === runId
    setBusy(true); setError('')
    try { await work() }
    catch(e) { if (current()) setError(e instanceof Error ? e.message : t.error) }
    finally { if (current()) setBusy(false) }
  }
  React.useEffect(() => startBridge((locale, initialQuery) => {
    if (resumeContext.current) { resumeContext.current = false; setContextRevision(value => value + 1) }
    setT(messages(locale))
    const parsed = libraryQuerySchema.safeParse(initialQuery ?? {})
    if (!parsed.success) { setError('DASHBOARD_NAVIGATION_INVALID'); setBusy(false); return }
    const key = JSON.stringify(parsed.data.parameters ?? {})
    if (key !== queryKey.current) { queryKey.current = key; setParameters(parsed.data.parameters ?? {}); void run(() => load()) }
  }, () => { void run(() => load()) }, change => {
    // Conversation routing changes request authority, not the library's data ownership.
    // Other invalidations (including unknown/legacy contexts) still reset conservatively.
    const { previous, current } = change ?? {}
    const retain = previous && current && (previous.projectId ?? null) === (current.projectId ?? null)
      && (previous.conversationId ?? null) !== (current.conversationId ?? null)
    const reload = !retain || !dataReady.current || loadingData.current
    resumeContext.current = !!retain
    ++generation.current; ++activeRun.current; ++sequence.current; loadingData.current = false
    setError(''); setBusy(reload)
    if (reload) queryKey.current = ''
    if (!retain) { dataReady.current = false; setData(undefined); setScope(value => value + 1) }
  }), [])
  return <main className="dashboard-shell" aria-busy={busy}>
    {error && <div role="alert" className="flex items-center justify-between gap-3 border-b px-4 py-3 text-destructive"><p className="min-w-0 break-words">{error}</p><Button variant="outline" onClick={() => void run(() => load())}><RefreshCw/>{t.refresh}</Button></div>}
    {!data ? <p role="status" className="p-6 text-muted-foreground">{t.libWorking}</p> : <LibraryContextRevision.Provider value={contextRevision}><div key={`${scope}:${JSON.stringify(parameters)}`} className="min-h-0 flex-1 overflow-auto">
      {page === 'explore' ? <ExploreView t={t} data={data} busy={busy} error={error} readOnly={readOnly} run={work => void run(work)} initialAudience={parameters.audience} initial={parameters} onQuery={next => void run(() => openLibrary('explore', next))}/> : page === 'templates' ? readOnly ? <ReadOnlyExamples t={t} templates/> : <ResourceLibrary t={t} data={data} initialAudience={parameters.audience} initialKind="analysis-template" initial={parameters} onQuery={next => void run(() => openLibrary('templates', next))}/> : !data.canEdit ? <p role="status" className="p-6">{t.draftAccessDenied}</p> : <DataLibrary t={t} data={data} initialTab={parameters.tab} refresh={() => load()} run={work => void run(work)} busy={busy}/>}
    </div></LibraryContextRevision.Provider>}
    {data?.hasMore && <div className="border-t p-3"><Button variant="outline" disabled={busy} onClick={() => void run(() => load(data.page + 1))}>{t.libLoadMore}</Button></div>}
  </main>
}
