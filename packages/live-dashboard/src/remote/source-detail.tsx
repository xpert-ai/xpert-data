import * as React from 'react'
import { z } from 'zod/v3'
import type { AnalyticsBinding, JSONValue } from '@xpert-ai/contracts'
import { Button, Badge, Select, SelectTrigger, SelectValue, SelectContent, SelectItem, ArrowLeft, ChevronRight, RefreshCw, Code2, Table2, Database } from '@xpert-ai/plugin-shadcn-ui'
import { analyticsDiscoveryResultSchema, type LibraryData } from '../lib/library.schema'
import { renderDatasetSchema } from '../lib/source-executions'
import { libraryAction } from './library-gateway'
import { DatasetPreview } from './dataset-preview'
import { SourceFields, sourceItemMetadata } from './source-fields'
import type { messages } from './i18n'

type Item = z.infer<typeof analyticsDiscoveryResultSchema>['items'][number]
export function SourceDetail({ source, t, onCreate, onUse, onConfigure, asDataset = false, busy: outerBusy }: {
  source: LibraryData['sources'][number]; t: ReturnType<typeof messages>; onCreate(binding: AnalyticsBinding, name: string): void;
  onUse(providerId: string): void; onConfigure?(): void; asDataset?: boolean; busy: boolean
}) {
  const [provider, setProvider] = React.useState(source.providers[0]?.id ?? '')
  const [result, setResult] = React.useState<z.infer<typeof analyticsDiscoveryResultSchema>>()
  const [selected, setSelected] = React.useState<Item>(), [preview, setPreview] = React.useState<z.infer<typeof renderDatasetSchema>>()
  const [history, setHistory] = React.useState<JSONValue[]>([]), [busy, setBusy] = React.useState(false), [previewBusy, setPreviewBusy] = React.useState(false), [error, setError] = React.useState('')
  const sequence = React.useRef(0)
  async function discover(request: JSONValue, nextHistory: JSONValue[]) {
    const current = ++sequence.current; setBusy(true); setError(''); setSelected(undefined); setPreview(undefined); setPreviewBusy(false)
    try {
      const value = await libraryAction('discover', { source: source.source, providerId: provider, request }, analyticsDiscoveryResultSchema)
      if (current !== sequence.current) return
      setResult(value); setHistory(nextHistory)
      if (value.items.length === 1 && sourceItemMetadata(value.items[0].metadata).fields.length) setSelected(value.items[0])
    } catch(error) { if (current === sequence.current) { setResult(undefined); setError(error instanceof Error ? error.message : t.error) } }
    finally { if (current === sequence.current) setBusy(false) }
  }
  React.useEffect(() => { setResult(undefined); if (provider) void discover({}, [{}]); return () => { ++sequence.current } }, [provider])
  const detail = sourceItemMetadata(selected?.metadata)
  function choose(item: Item) {
    if (item.inspectRequest) void discover(item.inspectRequest, [...history, item.inspectRequest])
    else { ++sequence.current; setSelected(item); setPreview(undefined); setPreviewBusy(false); setError('') }
  }
  async function query() {
    if (!detail.binding) return
    const current = ++sequence.current; setPreviewBusy(true); setError(''); setPreview(undefined)
    try { const value = await libraryAction('preview-query', { binding: detail.binding, controls: {} }, renderDatasetSchema); if (current === sequence.current) setPreview(value) }
    catch(error) { if (current === sequence.current) setError(error instanceof Error ? error.message : t.error) }
    finally { if (current === sequence.current) setPreviewBusy(false) }
  }
  const kindLabel = (item: Item) => { const kind = sourceItemMetadata(item.metadata).kind; return kind === 'table' ? t.sourceTable : kind === 'view' ? t.sourceView : item.kind === 'collection' ? t.libFolder : asDataset ? t.libDataset : t.sourceResource }
  return <div className="space-y-5 p-5 sm:p-6">
    <header className="flex flex-wrap items-start justify-between gap-3 border-b pb-4"><div className="min-w-0 space-y-2"><h3 className="break-words text-lg font-semibold tracking-tight">{source.name}</h3><div className="flex flex-wrap gap-2"><Badge variant="outline">{asDataset ? source.providers.some(item => item.id === 'file.table') ? t.dataFileDataset : t.dataAnalysisDataset : t.libConnection}</Badge>{!asDataset && provider && <Badge variant="secondary">{busy ? t.sourceConnecting : result ? t.sourceConnected : error ? t.sourceUnavailable : t.sourceConnecting}</Badge>}</div></div><div className="flex flex-wrap gap-2">
      {onConfigure && <Button variant="outline" disabled={outerBusy} onClick={onConfigure}><Code2/>{t.dataConfigureDatabase}</Button>}
      {asDataset && <Button disabled={!provider || busy || outerBusy} onClick={() => onUse(provider)}>{t.libUseDataset}</Button>}
    </div></header>
    {!provider && <p className="text-sm text-muted-foreground">{t.dataDatabaseProviderRequired}</p>}
    {source.providers.length > 1 && <Select value={provider} onValueChange={setProvider} disabled={busy}><SelectTrigger aria-label={t.libQueryMethod}><SelectValue/></SelectTrigger><SelectContent>{source.providers.map(item => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select>}
    <section className="space-y-3" aria-label={asDataset ? t.sourceDatasetContents : t.sourceTables}>
      <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-semibold">{asDataset ? t.sourceDatasetContents : t.sourceTables}</h3><div className="flex gap-2">{history.length > 1 && <Button variant="ghost" disabled={busy} onClick={() => { const previous = history.slice(0,-1); void discover(previous.at(-1)!, previous) }}><ArrowLeft/>{t.libBack}</Button>}<Button variant="ghost" disabled={busy || !provider} onClick={() => void discover(history.at(-1) ?? {}, history.length ? history : [{}])}><RefreshCw/>{t.refresh}</Button></div></div>
      {busy ? <p role="status" className="py-4 text-sm text-muted-foreground">{t.libWorking}</p> : <div className="divide-y rounded-lg border">{result?.items.map(item => <Button key={item.id} variant={selected?.id === item.id ? 'secondary' : 'ghost'} className="h-auto min-h-11 w-full justify-start rounded-none px-3 py-2" aria-label={item.name} aria-pressed={selected?.id === item.id} onClick={() => choose(item)}>{item.kind === 'collection' ? <Database/> : <Table2/>}<span className="min-w-0 flex-1 truncate text-left">{item.name}</span><Badge variant="outline">{kindLabel(item)}</Badge><ChevronRight/></Button>)}</div>}
      {!busy && result && !result.items.length && <p className="text-sm text-muted-foreground">{t.libNoResources}</p>}
      {result?.nextRequest && <Button variant="outline" disabled={busy} onClick={() => void discover(result.nextRequest!, [...history.slice(0,-1),result.nextRequest!])}>{t.libLoadMore}</Button>}
    </section>
    {selected ? <section className="space-y-4" aria-label={t.sourceSelectedTable}>
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-semibold">{selected.name}</h3><p className="mt-1 text-xs text-muted-foreground">{detail.fields.length} {t.libFields}</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={!detail.binding || busy || previewBusy || outerBusy} onClick={() => void query()}><RefreshCw/>{t.libPreview}</Button><Button disabled={!detail.binding || busy || outerBusy} onClick={() => { if (detail.binding) onCreate(detail.binding, asDataset ? source.name : selected.name) }}>{asDataset ? t.dataSaveQueryDataset : t.libCreateDataset}</Button></div></div>
      {detail.fields.length > 0 && <SourceFields fields={detail.fields} t={t}/>}
      {!detail.binding && <p className="text-sm text-muted-foreground">{t.sourceQueryUnavailable}</p>}
      {previewBusy && <p role="status" className="text-sm text-muted-foreground">{t.libWorking}</p>}
      {preview && <DatasetPreview result={preview} t={t}/>}
    </section> : !busy && !!result?.items.length && <p className="text-sm text-muted-foreground">{t.sourceSelectTable}</p>}
    {error && <div role="alert" className="space-y-2 text-sm text-destructive"><p>{t.sourceReadFailed}</p><details className="text-xs"><summary>{t.libErrorDetails}</summary><p className="break-all">{error}</p></details></div>}
  </div>
}
