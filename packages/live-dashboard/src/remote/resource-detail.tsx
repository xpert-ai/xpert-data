import { createSecureUuid } from '@xpert-ai/plugin-sdk/browser'
import * as React from 'react'
import { z } from 'zod/v3'
import { Badge, Button, Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from '@xpert-ai/plugin-shadcn-ui'
import { resourceV2Schema } from '../lib/library/resource-contract'
import type { LibraryData } from '../lib/library.schema'
import type { DirectoryItem } from '../lib/library/directory-contract'
import { libraryAction, useResourceTask } from './library-gateway'
import { requestHost } from './bridge'
import { ResourceImage } from './library-directory'
import type { messages } from './i18n'
import { LibraryContextRevision, useLibraryRead } from './library-context'
const detailSchema = z.object({ document: resourceV2Schema, capabilities: z.object({ canExport: z.boolean(), canPublish: z.boolean(), canWithdraw: z.boolean(), reasons: z.array(z.string()) }),
  execution: z.object({ supportsInstantiation: z.boolean(), canPrepareTask: z.boolean(), reasons: z.array(z.string()) }) })
type T = ReturnType<typeof messages>
/** @beta Fixed-version resource details and composer preparation; never sends or executes a task. */
export function ResourceDetail({ item, t, data, onClose, onChanged, onImport }: { item: DirectoryItem; t: T; data: LibraryData; onClose(): void; onChanged(): void; onImport?(): void }) {
  const [actionError, setError] = React.useState(''), [busy, setBusy] = React.useState(false)
  const lookup = useLibraryRead(JSON.stringify([item.releaseId, item.builtinKey]), () => item.releaseId
    ? libraryAction('resource-open', { releaseId: item.releaseId }, detailSchema) : Promise.resolve(undefined))
  const detail = lookup.data, error = actionError || lookup.error
  const [publish, setPublish] = React.useState(false), [inserted, setInserted] = React.useState(false)
  const intent = React.useRef<string>(), lock = React.useRef(false), alive = React.useRef(true)
  const contextRevision = React.useContext(LibraryContextRevision), context = React.useRef(contextRevision)
  context.current = contextRevision
  React.useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  React.useEffect(() => { intent.current = undefined; lock.current = false; setInserted(false); setError(''); setBusy(false) }, [contextRevision])
  async function run(work: () => Promise<void>) { if (lock.current) return; lock.current = true; setBusy(true); setError('')
    const revision = context.current, current = () => alive.current && context.current === revision
    try { await work() } catch (error) { if (current()) setError(error instanceof Error ? error.message : t.error) }
    finally { if (current()) { lock.current = false; setBusy(false) } } }
  async function use() {
    if (!item.releaseId && !item.builtinKey) return
    intent.current ??= createSecureUuid()
    const revision = context.current
    if (item.kind === 'example-task') await useResourceTask(item.builtinKey ? { builtinKey: item.builtinKey } : item.releaseId!, intent.current)
    if (alive.current && context.current === revision) setInserted(true)
  }
  const blocked = [...(detail?.execution.reasons ?? []), ...(detail?.capabilities.reasons ?? [])]
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose() }}><DialogContent className="dashboard-import-dialog overflow-y-auto">
    <DialogHeader><DialogTitle>{item.title}</DialogTitle><DialogDescription>{item.description}</DialogDescription></DialogHeader>
    {(item.coverKey || item.coverAssetId) && <div className="mx-auto w-full max-w-lg overflow-hidden rounded-xl"><ResourceImage item={item}/></div>}
    {item.kind === 'example-task' && <div className="space-y-2 text-sm text-muted-foreground"><p>{item.dataMode === 'demo' ? t.exploreDemoData : item.dataMode === 'web' ? t.exploreWebData : item.dataMode === 'external' ? t.exploreExternalData : ''}</p>{item.requirements.map(requirement => <p key={requirement}>{requirement}</p>)}</div>}
    {item.kind === 'example-task' && item.builtinKey && !item.releaseId ? <p className="text-sm text-muted-foreground">{t.exploreBuiltinHint}</p> : item.state !== 'released' ? <section className="space-y-3 border-t pt-4"><Badge variant="outline">{item.state === 'planned' ? t.shellPlanned : t.v2NotInstalled}</Badge><p className="text-sm text-muted-foreground">{item.state === 'planned' ? t.shellPlaceholderHint : t.v2InstallHint}</p>{item.features.map(feature => <Badge className="mr-2" variant="secondary" key={feature}>{feature}</Badge>)}</section> : !detail && !error ? <p role="status">{t.libWorking}</p> : detail && <>
      <p className="text-sm text-muted-foreground">{detail.document.version} · {detail.document.license.identifier}</p>
      {detail.document.kind === 'public-dataset' && <p className="text-sm">{t.v2DatasetColumns.replace('{count}', String(detail.document.content.columns.length))} · {detail.document.provenance.description}</p>}
      {!!detail.document.dependencies.length && <section className="space-y-2"><h3 className="text-sm font-medium">{t.v2Dependencies}</h3>{detail.document.dependencies.map(dep => <p className="text-sm text-muted-foreground" key={dep.alias}>{dep.alias} · {dep.version}</p>)}</section>}
      {blocked.map(reason => <p className="break-words text-sm text-muted-foreground" key={reason}>{reason}</p>)}
    </>}
    {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}{inserted && <p role="status" className="text-sm">{t.exploreReady}</p>}
    <DialogFooter className="flex-wrap gap-2"><Button variant="outline" onClick={onClose} disabled={busy}>{t.shellClose}</Button>
      {!item.builtinKey && item.state === 'not-installed' && data.canEdit && onImport && <Button onClick={onImport}><span>{t.catalogImport}</span></Button>}
      {item.releaseId && detail?.capabilities.canExport && <Button variant="outline" disabled={busy} onClick={() => void run(async () => { const grant = z.object({ url: z.string().url(), fileName: z.string() }).parse(await requestHost('requestFileAccess', { fileKey: `library-v2/${item.releaseId}`, purpose: 'download' })); const a = document.createElement('a'); a.href = grant.url; a.download = grant.fileName; a.rel = 'noopener'; a.click() })}>{t.catalogExport}</Button>}
      {data.canEdit && detail?.capabilities.canPublish && <Button variant="outline" disabled={busy} onClick={() => setPublish(true)}>{t.catalogPublish}</Button>}
      {data.canEdit && detail?.capabilities.canWithdraw && <Button variant="outline" disabled={busy} onClick={() => void run(async () => { await libraryAction('resource-withdraw', { releaseId: item.releaseId }, z.object({ releaseId: z.string() })); onChanged(); onClose() })}>{t.catalogUnpublish}</Button>}
      {item.kind === 'example-task' && item.builtinKey && !item.releaseId && <Button disabled={!data.canEdit || busy || inserted} onClick={() => void run(use)}>{busy ? t.explorePreparing : inserted ? t.exploreInserted : t.exploreStartTask}</Button>}
      {detail && detail.document.kind === 'example-task' && <Button disabled={!data.canEdit || busy || inserted || !detail.execution.canPrepareTask} onClick={() => void run(use)}>{busy ? t.explorePreparing : inserted ? t.exploreInserted : t.exploreUse}</Button>}
    </DialogFooter>
    <AlertDialog open={publish} onOpenChange={setPublish}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t.catalogPublish}</AlertDialogTitle><AlertDialogDescription>{t.catalogPublishWarning}</AlertDialogDescription></AlertDialogHeader>{error && <p role="alert">{error}</p>}<AlertDialogFooter><AlertDialogCancel disabled={busy}>{t.cancel}</AlertDialogCancel><Button disabled={busy} onClick={() => void run(async () => { await libraryAction('resource-publish', { releaseId: item.releaseId, confirmed: true }, z.object({})); setPublish(false); onChanged(); onClose() })}>{t.catalogConfirmPublish}</Button></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </DialogContent></Dialog>
}
