import { createPortal } from 'react-dom'
import type { AnalyticsBinding } from '@xpert-ai/contracts'
import { dataConnectionsSchema } from '../lib/data-source.schema'
import { taskDraftV2Schema } from '../lib/library/execution-contract'
import { captureViewScope } from './bridge'
import { DataSourceSetup } from './data-source-setup'
import * as React from 'react'
import { z } from 'zod/v3'
import { Button, Input, Tabs, TabsList, TabsTrigger, Badge, Database, FileSpreadsheet, Table2, Plus, Search, RefreshCw, Code2, Trash2,
  AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from '@xpert-ai/plugin-shadcn-ui'
import { datasetRecordSchema, type DatasetRecord, type LibraryData } from '../lib/library.schema'
import { renderDatasetSchema } from '../lib/source-executions'
import { i18n, type messages } from './i18n'
import { libraryAction, libraryCommand, manageDatabaseConnection } from './library-gateway'
import { DatasetPreview } from './dataset-preview'
import { DatasetEditor } from './dataset-editor'
import { DatasetCreateWizard } from './data-create-wizard'
import { DataConnectionSetup } from './data-connection-setup'
import { DataLibraryLayout } from './data-library-layout'
import { SourceDetail } from './source-detail'

type T = ReturnType<typeof messages>
type Source = LibraryData['sources'][number]
export function DataLibrary({ t, data, initialTab, refresh, run, busy, onUseDataset }: { t: T; data: LibraryData; initialTab?: string; refresh(): Promise<void>; run(work: () => Promise<void>): void; busy: boolean; onUseDataset?(artifactId: string): Promise<void> }) {
  const [tab, setTab] = React.useState(initialTab === 'sources' ? 'sources' : 'datasets'), [search, setSearch] = React.useState('')
  const [selected, setSelected] = React.useState<DatasetRecord>(), [result, setResult] = React.useState<z.infer<typeof renderDatasetSchema>>()
  const [source, setSource] = React.useState<Source>(), [editor, setEditor] = React.useState<{ record?: DatasetRecord; source?: Source; initialBinding?: AnalyticsBinding; initialName?: string; reuse?: boolean } | null>(null)
  const [setupRevision, setSetupRevision] = React.useState(0), [notice, setNotice] = React.useState('')
  const [analysis, setAnalysis] = React.useState<Source>(), [setup, setSetup] = React.useState<false | 'file' | z.infer<typeof dataConnectionsSchema>[number]>(false)
  React.useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(''), 4500); return () => window.clearTimeout(timer) }, [notice])
  async function useData(action: 'data-use-source' | 'data-use-dataset', input: object) { const current = captureViewScope(); const draft = await libraryAction(action, input, taskDraftV2Schema); current(); draft.text = t.dataUsePrompt + '\n\n' + draft.text; await libraryCommand('assistant.composer.insert', draft); setNotice(t.exploreReady) }
  const [databaseId, setDatabaseId] = React.useState('')
  const [sourceRevision, setSourceRevision] = React.useState(0)
  React.useEffect(() => { if (!databaseId) return; const found = data.sources.find(item => item.source.kind === 'data-source' && item.source.dataSourceId === databaseId); if (found) { setSource(found); setDatabaseId('') } }, [databaseId, data.sources])
  async function configureDatabase(id?: string, typeId?: string) {
    if (!data.canManageDataSources) return
    const receipt = await manageDatabaseConnection(id, typeId)
    if (receipt.status === 'cancelled') return
    await refresh(); setTab('sources'); setSearch(''); setDatabaseId(receipt.dataSourceId!); setSourceRevision(value => value + 1); setNotice(t.dataDatabaseSaved)
  }
  const [removing, setRemoving] = React.useState(false), [removeError, setRemoveError] = React.useState(''), [removeBusy, setRemoveBusy] = React.useState(false)
  const filteredDatasets = data.datasets.filter(item => `${item.name} ${item.description}`.toLocaleLowerCase().includes(search.toLocaleLowerCase()))
  const filteredSources = data.sources.filter(item => item.source.kind === 'data-source' && item.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()))
  const filteredAnalysis = data.sources.filter(item => item.source.kind !== 'data-source' && item.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()))
  async function choose(id: string) { setAnalysis(undefined); setSetup(false); setEditor(null); setResult(undefined); setSelected(await libraryAction('dataset-open', { artifactId: id }, datasetRecordSchema)) }
  const startSource = () => { setSetup(false); setTab('sources'); setSource(undefined); setSearch(''); setSetupRevision(value => value + 1) }
  const savedDataset = async (record: DatasetRecord) => { await refresh(); setAnalysis(undefined); setSetup(false); setSelected(record); setResult(undefined); setTab('datasets'); setEditor(null) }
  return <div className="flex h-full min-h-0 flex-col">
    {notice && createPortal(<div role="status" aria-live="polite" className="library-notification fixed right-4 top-4 z-50 max-w-[calc(100%-2rem)] rounded-lg border bg-popover px-4 py-3 text-sm text-popover-foreground shadow-lg">{notice}</div>, document.body)}
    <header className="data-library-header"><Tabs value={tab} onValueChange={value => { setTab(value); setSearch('') }}><TabsList aria-label={t.libData}><TabsTrigger value="datasets">{t.libDatasets}</TabsTrigger><TabsTrigger value="sources">{t.libSources}</TabsTrigger></TabsList></Tabs></header>
    <DataLibraryLayout resizeLabel={t.dataResizeSidebar} sidebar={<aside className="data-library-sidebar"><div className="relative border-b p-3"><Search className="pointer-events-none absolute left-6 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true"/><Input className="pl-9" value={search} placeholder={tab === 'datasets' ? t.dataSearchDatasets : t.dataSearchSources} aria-label={t.libSearchData} onChange={e => setSearch(e.target.value)}/></div><div className="data-library-list">
        {tab === 'datasets' ? <>
          {filteredDatasets.map(item => <Button className="justify-start" title={item.name} variant={!analysis && selected?.artifactId === item.artifactId ? 'secondary' : 'ghost'} key={item.artifactId} disabled={busy} onClick={() => run(() => choose(item.artifactId))}><Table2/><span className="truncate">{item.name}</span></Button>)}
          {filteredAnalysis.map((item, i) => <Button className="justify-start" title={item.name} variant={analysis === item ? 'secondary' : 'ghost'} key={i} disabled={busy} onClick={() => { setSelected(undefined); setSetup(false); setEditor(null); setAnalysis(item) }}>{item.providers.some(provider => provider.id === 'file.table') ? <FileSpreadsheet/> : <Table2/>}<span className="truncate">{item.name}</span></Button>)}
        </> : filteredSources.map((item, i) => <Button className="justify-start" title={item.name} variant={source === item ? 'secondary' : 'ghost'} key={i} onClick={() => setSource(item)}><Database/><span className="truncate">{item.name}</span></Button>)}
        {!(tab === 'datasets' ? filteredDatasets.length + filteredAnalysis.length : filteredSources.length) && <p className="p-3 text-sm text-muted-foreground">{search ? t.libNoMatches : tab === 'datasets' ? t.libNoDatasets : t.libNoSources}</p>}
      </div><div className="border-t p-3"><Button className="w-full justify-start" variant="ghost" disabled={busy || !data.canEdit} onClick={() => { if (tab === 'sources') startSource(); else { setSelected(undefined); setAnalysis(undefined); setSetup(false); setEditor(null); setResult(undefined) } }}><Plus/>{tab === 'sources' ? t.dataNewConnection : t.libCreateDataset}</Button></div></aside>}>
      <section className="data-library-content" aria-label={tab === 'datasets' ? t.libDatasets : t.libSources}>
        {tab === 'sources' ? source ? <SourceDetail key={`${JSON.stringify(source.source)}:${sourceRevision}`} onConfigure={data.canManageDataSources && source.source.kind === 'data-source' ? () => { const ref = source.source; if (ref.kind === 'data-source') run(() => configureDatabase(ref.dataSourceId)) } : undefined} source={data.sources.find(item => JSON.stringify(item.source) === JSON.stringify(source.source)) ?? source} t={t} onCreate={(initialBinding, initialName) => { setAnalysis(undefined); setSetup(false); setSelected(undefined); setEditor({ source, initialBinding, initialName }); setTab('datasets') }} onUse={providerId => run(() => useData('data-use-source', { source: source.source, providerId }))} busy={busy}/> : <DataConnectionSetup key={setupRevision} t={t} canManage={!!data.canManageDataSources} onCreate={typeId => configureDatabase(undefined, typeId)} onConnection={connection => { setTab('datasets'); setSelected(undefined); setAnalysis(undefined); setSetup(connection); setSetupRevision(value => value + 1) }}/>
        : setup ? <DataSourceSetup key={setupRevision} t={t} initialConnection={setup === 'file' ? undefined : setup} onClose={() => setSetup(false)} onSaved={async receipt => { await refresh(); setAnalysis({ source: receipt.source, name: receipt.name, providers: [{ id: receipt.providerId, name: receipt.providerId, operations: [] }] }); setSelected(undefined); setSetup(false); setNotice(t.dataFileDatasetSaved) }}/>
        : analysis ? <SourceDetail key={JSON.stringify(analysis.source)} asDataset source={data.sources.find(item => JSON.stringify(item.source) === JSON.stringify(analysis.source)) ?? analysis} t={t} onCreate={(initialBinding, initialName) => { setEditor({ source: analysis, initialBinding, initialName }); setAnalysis(undefined) }} onUse={providerId => run(() => useData('data-use-source', { source: analysis.source, providerId }))} busy={busy}/>
 : editor && !editor.record ? <DatasetEditor inline t={t} data={data} {...editor} onClose={() => setEditor(null)} onSaved={savedDataset}/> : selected ? <div className="space-y-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4"><div className="space-y-2"><h3 className="text-lg font-semibold tracking-tight">{selected.name}</h3><p className="text-sm text-muted-foreground">{selected.description}</p><Badge variant="outline">{selected.fields} {t.libFields} · r{selected.revision}</Badge></div><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={() => setEditor({ record: selected })}><Code2/>{t.libEditDataset}</Button><Button disabled={busy} onClick={() => run(() => onUseDataset ? onUseDataset(selected.artifactId) : useData('data-use-dataset', { artifactId: selected.artifactId }))}>{t.libUseDataset}</Button></div></div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-muted-foreground">{t.libSource}</dt><dd>{data.sources.find(item => JSON.stringify(item.source) === JSON.stringify(selected.source))?.name ?? t.libSourceUnavailable}</dd></div><div><dt className="text-muted-foreground">{t.libUpdated}</dt><dd>{selected.updatedAt ? new Date(selected.updatedAt).toLocaleString(i18n.getLocale()) : '—'}</dd></div></dl>
          <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-semibold">{t.libPreview}</h3><Button variant="outline" disabled={busy} onClick={() => run(async () => setResult(await libraryAction('dataset-preview', { artifactId: selected.artifactId }, renderDatasetSchema)))}><RefreshCw/>{t.libRunQuery}</Button></div>
          {result ? <DatasetPreview result={result} t={t}/> : <p className="border-y py-8 text-sm text-muted-foreground">{t.libPreviewHint}</p>}
          <details className="text-sm"><summary>{t.libQueryConfig}</summary><pre className="mt-2 max-h-64 overflow-auto bg-muted p-3 text-xs">{JSON.stringify(selected.definition.binding.payload, null, 2)}</pre></details>
          <Button variant="ghost" disabled={busy} onClick={() => { setRemoveError(''); setRemoving(true) }}><Trash2/>{t.libDeleteDataset}</Button>
        </div> : <DatasetCreateWizard t={t} data={data} busy={busy} onSource={source => { if (source.source.kind === 'data-source') { setSource(source); setTab('sources') } else setAnalysis(source) }} onReuse={() => setEditor({ reuse: true })} onConnect={startSource} onFile={() => { setSetup('file'); setSetupRevision(value => value + 1) }}/>}
      </section>
    </DataLibraryLayout>
    {editor?.record && <DatasetEditor t={t} data={data} {...editor} onClose={() => setEditor(null)} onSaved={savedDataset}/>}
    <AlertDialog open={removing} onOpenChange={open => { if (!removeBusy) setRemoving(open) }}><AlertDialogContent><AlertDialogTitle>{t.libDeleteDataset}</AlertDialogTitle><AlertDialogDescription>{t.libDeleteHint} {selected?.name}</AlertDialogDescription>{removeError && <p role="alert" className="text-destructive">{removeError}</p>}<AlertDialogFooter><AlertDialogCancel disabled={removeBusy}>{t.cancel}</AlertDialogCancel><Button variant="destructive" disabled={removeBusy} onClick={() => {
      if (!selected) return
      setRemoveBusy(true); setRemoveError('')
      void libraryAction('dataset-delete', { artifactId: selected.artifactId, expectedRevision: selected.revision, confirmed: true }, z.object({ artifactId: z.string() })).then(async () => { setRemoving(false); setSelected(undefined); setResult(undefined); await refresh() }).catch(e => setRemoveError(String(e.message))).finally(() => setRemoveBusy(false))
    }}>{t.libDeleteDataset}</Button></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>
}
