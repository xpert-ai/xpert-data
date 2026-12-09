import * as React from 'react'
import { z } from 'zod/v3'
import { createSecureUuid } from '@xpert-ai/plugin-sdk/browser'
import { Button, Input, Label, ArrowLeft, Upload, RefreshCw } from '@xpert-ai/plugin-shadcn-ui'
import type { JSONValue } from '@xpert-ai/contracts'
import { connectionInspectionSchema, dataConnectionsSchema, sourceReceiptSchema, fileSetupSchema } from '../lib/data-source.schema'
import { libraryAction } from './library-gateway'
import { requestHost } from './bridge'
import { DataConfigForm, JsonConfig, objectValue, schemaDefaults } from './data-config-form'
import type { messages } from './i18n'
import { DataCreateCard } from './data-create-wizard'

export function DataSourceSetup({ t, onClose, onSaved, initialConnection }: { t: ReturnType<typeof messages>; onClose(): void; initialConnection?: z.infer<typeof dataConnectionsSchema>[number]; onSaved(receipt: z.infer<typeof sourceReceiptSchema>): Promise<void> }) {
  const [connections, setConnections] = React.useState<z.infer<typeof dataConnectionsSchema>>([]), [selected, setSelected] = React.useState<z.infer<typeof dataConnectionsSchema>[number]>()
  const [inspection, setInspection] = React.useState<z.infer<typeof connectionInspectionSchema>>(), [input, setInput] = React.useState<JSONValue>({}), [definition, setDefinition] = React.useState<JSONValue>({})
  const [sample, setSample] = React.useState<z.infer<typeof fileSetupSchema>>(), [name, setName] = React.useState(''), [busy, setBusy] = React.useState(true), [error, setError] = React.useState('')
  const upload = React.useRef<HTMLInputElement>(null), requestId = React.useRef(createSecureUuid()), alive = React.useRef(true), pending = React.useRef(false)
  React.useEffect(() => { alive.current = true; void libraryAction('data-connections', {}, dataConnectionsSchema).then(async value => {
    if (!alive.current) return
    setConnections(value.filter(item => item.providerId === 'file.table'))
    const connection = initialConnection ? value.find(item => item.providerId === initialConnection.providerId && item.connectionKey === initialConnection.connectionKey) : value.find(item => item.providerId === 'file.table')
    if (connection) await choose(connection)
  }).catch(e => { if (alive.current) setError(e.message) }).finally(() => { if (alive.current) setBusy(false) }); return () => { alive.current = false } }, [])
  async function work(fn: () => Promise<void>) { if (pending.current) return; pending.current = true; setBusy(true); setError(''); try { await fn() } catch (e) { if (alive.current) setError(e instanceof Error ? e.message : t.error) } finally { pending.current = false; if (alive.current) setBusy(false) } }
  async function choose(connection: z.infer<typeof dataConnectionsSchema>[number]) {
    const result = await libraryAction('data-inspect', { providerId: connection.providerId, connectionKey: connection.connectionKey, input: {} }, connectionInspectionSchema)
    if (!alive.current) return
    setSelected(connection); setInspection(result); setInput({}); setSample(undefined); setName(''); setDefinition(schemaDefaults(result.definitionSchema)); requestId.current = createSecureUuid()
  }
  async function uploadFile(file: File) {
    if (file.size > 4_000_000) throw new Error(t.dataFileLimit)
    const result = z.object({ success: z.literal(true), data: fileSetupSchema }).parse(await requestHost('executeFileAction', { actionKey: 'data-upload', input: { requestId: createSecureUuid() }, file: { name: file.name, type: file.type, size: file.size, buffer: await file.arrayBuffer() } })).data
    if (alive.current) { setSample(result); setName(result.name); setDefinition(result.definition); requestId.current = createSecureUuid() }
  }
  return <div className="data-create-wizard" aria-busy={busy}>
    <header className="data-create-heading"><Button variant="ghost" size="icon" disabled={busy} onClick={onClose} aria-label={t.libBack}><ArrowLeft/></Button><div><h2 className="text-base font-semibold">{initialConnection ? t.dataConfigureSource : t.dataImportFileDataset}</h2><p className="mt-1 text-sm text-muted-foreground">{selected ? selected.providerId === 'file.table' ? t.dataFileHint : selected.name : t.dataFileConnectionHint}</p></div></header>
    <div className="space-y-6 p-5 sm:p-6">
    {error && <div role="alert" className="space-y-2 text-sm text-destructive"><p>{t.dataSetupFailed}</p><details><summary>{t.libErrorDetails}</summary><p className="break-all">{error}</p></details></div>}
    {!selected && <section className="space-y-6">
      <div className="data-create-grid">{connections.map(connection => <DataCreateCard key={`${connection.providerId}:${connection.connectionKey}`} icon={Upload} title={t.dataFileConnection} description={t.dataFileConnectionHint} disabled={busy} onClick={() => void work(() => choose(connection))}/>)}</div>
      {!busy && !connections.length && <p className="text-sm text-muted-foreground">{t.dataNoConnections}</p>}
    </section>}
    {selected && inspection && <fieldset disabled={busy} className="min-w-0 space-y-5">
      <div className="flex items-center justify-between gap-3 border-b pb-3"><h3 className="text-sm font-semibold">{t.dataConfigureSource}</h3>{selected.providerId === 'file.table' && <><input ref={upload} type="file" accept=".csv,.json" className="hidden" aria-label={t.dataUpload} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void work(() => uploadFile(file)) }}/><Button variant="outline" onClick={() => upload.current?.click()}><Upload/>{t.dataUpload}</Button></>}</div>
      {selected.providerId === 'file.table' && <p className="text-sm text-muted-foreground">{t.dataFileHint}</p>}
      {sample && <div className="space-y-2"><p className="text-sm">{t.dataSampleCount.replace('{count}', String(sample.totalRows))}</p><div className="max-h-56 overflow-auto rounded-md border"><table className="w-full whitespace-nowrap text-left text-xs"><thead className="bg-muted"><tr>{sample.headers.map(header => <th className="px-3 py-2 font-medium" key={header}>{header}</th>)}</tr></thead><tbody>{sample.rows.map((row, index) => <tr key={index} className="border-t">{row.map((cell, i) => <td className="max-w-64 truncate px-3 py-2" key={i}>{cell === null ? '—' : String(cell)}</td>)}</tr>)}</tbody></table></div></div>}
      <details className="space-y-3"><summary className="text-sm font-medium">{t.dataInspectConnection}</summary><DataConfigForm schema={inspection.inspectSchema} value={input} onChange={setInput} t={t} path="inspect"/><Button variant="outline" onClick={() => void work(async () => { const next = await libraryAction('data-inspect', { providerId: selected.providerId, connectionKey: selected.connectionKey, input: objectValue(input) }, connectionInspectionSchema); if (alive.current) setInspection(next) })}><RefreshCw/>{t.dataInspectConnection}</Button><pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all bg-muted p-3 text-xs">{JSON.stringify(inspection.metadata, null, 2)}</pre><p className="whitespace-pre-wrap text-xs text-muted-foreground">{inspection.instructions}</p></details>
      <div className="space-y-2"><Label htmlFor="source-name">{selected.providerId === 'file.table' ? t.dataFileDatasetName : t.dataSourceName}</Label><Input id="source-name" value={name} maxLength={160} onChange={event => { setName(event.target.value); requestId.current = createSecureUuid() }}/></div>
      <DataConfigForm schema={inspection.definitionSchema} value={definition} onChange={next => { setDefinition(next); requestId.current = createSecureUuid() }} t={t}/>
      <details className="space-y-3"><summary className="text-sm">{t.dataAdvancedConfig}</summary><JsonConfig value={definition} onChange={next => { setDefinition(next); requestId.current = createSecureUuid() }} label={t.dataAdvancedConfig} t={t}/></details>
      <div className="flex flex-wrap items-center justify-end gap-3 border-t pt-4"><Button variant="outline" onClick={onClose}>{t.cancel}</Button><Button disabled={busy || !name.trim()} onClick={() => void work(async () => { const receipt = await libraryAction('data-register', { providerId: selected.providerId, connectionKey: selected.connectionKey, requestId: requestId.current, name, definition: objectValue(definition) }, sourceReceiptSchema); if (alive.current) await onSaved(receipt) })}>{busy ? t.libWorking : t.dataSaveSource}</Button></div>
    </fieldset>}
    {busy && <p role="status" className="text-sm text-muted-foreground">{t.libWorking}</p>}
    </div>
  </div>
}
