import { AssetThumbnail } from './asset-thumbnail'
import type { ThumbnailInput } from '../lib/thumbnail.schema'
import * as React from 'react'
import { z } from 'zod/v3'
import { createSecureUuid } from '@xpert-ai/plugin-sdk/browser'
import { WORKBENCH_FILE_OPEN_COMMAND, WORKBENCH_NAVIGATION_OPEN_COMMAND } from '@xpert-ai/contracts'
import { Button, Input, Folder, FileText, FileSpreadsheet, ChartNoAxesCombined, Table2, List, Search, Upload, Plus, RefreshCw, ChevronDown, ChevronRight, ArrowLeft, MoreHorizontal, Trash2,
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
  AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from '@xpert-ai/plugin-shadcn-ui'
import { assetFilesPageSchema, assetLocationSchema, type AssetLocation, type AssetFile } from '../lib/asset-library.schema'
import { dashboardPickerPageSchema, dashboardSummarySchema } from '../lib/dashboard-view.schema'
import { dashboardProjectSchema, dashboardProjectsSchema } from '../lib/projects.schema'
import { DASHBOARD_DOCUMENT_VIEW_KEY, DASHBOARD_VIEW_KEY } from '../lib/dashboard-navigation'
import { requestHost, startBridge, captureViewScope } from './bridge'
import { invalidatePickerCache } from './picker-cache'
import { openDashboardTab } from './open-dashboard-tab'
import { openLibrary, libraryAction, libraryCommand } from './library-gateway'
import { useAssetPage } from './asset-library-data'
import { useDashboardDiscovery } from './dashboard-discovery-data'
import { ImportDialog } from './import-dialog'
import { messages, i18n } from './i18n'
import './asset-library.css'

type Copy = ReturnType<typeof messages>
type Dashboard = z.infer<typeof dashboardSummarySchema>
const contextSchema = z.object({ currentProject: dashboardProjectSchema.nullable(), sharedAvailable: z.boolean(), access: z.object({ canEdit: z.boolean(), canManage: z.boolean(), canReadDraft: z.boolean() }) })
type Context = z.infer<typeof contextSchema>
const initialLocation: AssetLocation = { path: '', section: 'assets', layout: 'list', search: '' }
const success = z.object({ success: z.literal(true) })

export function AssetLibraryApp() {
  const [t, setMessages] = React.useState(() => messages('en'))
  const [context, setContext] = React.useState<Context | null>(null)
  const [location, setLocation] = React.useState(initialLocation)
  const locationRef = React.useRef(location), contextRequest = React.useRef<Promise<Context>>(), epoch = React.useRef(0)
  const [error, setError] = React.useState(''), [busy, setBusy] = React.useState(false), [importing, setImporting] = React.useState(false)
  const [creating, setCreating] = React.useState<'folder' | 'dashboard' | null>(null), [name, setName] = React.useState('')
  const createId = React.useRef(''), input = React.useRef<HTMLInputElement>(null)
  async function run(work: () => Promise<void>) {
    const generation = epoch.current
    setBusy(true); setError('')
    try { await work() } catch { if (generation === epoch.current) setError(t.assetOperationFailed) }
    finally { if (generation === epoch.current) setBusy(false) }
  }
  async function navigate(next: AssetLocation) {
    locationRef.current = next; setLocation(next)
    await libraryCommand(WORKBENCH_NAVIGATION_OPEN_COMMAND, { target: 'workbench.view', viewKey: DASHBOARD_VIEW_KEY,
      parameters: { assetPath: next.path, assetSection: next.section, assetLayout: next.layout, assetSearch: next.search } })
  }
  async function openDashboard(item: Dashboard, current = context) {
    if (current?.currentProject) await openDashboardTab(item.artifactId, undefined, current.access.canReadDraft ? 'draft' : 'published')
    else await libraryCommand(WORKBENCH_NAVIGATION_OPEN_COMMAND, { target: 'workbench.view', viewKey: DASHBOARD_DOCUMENT_VIEW_KEY, selectionId: item.artifactId, parameters: {} })
  }
  React.useEffect(() => startBridge((locale, query) => {
    setMessages(messages(locale))
    const next = assetLocationSchema.safeParse(query ?? {})
    if (!next.success) { setError(messages(locale).assetInvalidLocation); return }
    locationRef.current = next.data; setLocation(next.data)
    const generation = epoch.current
    contextRequest.current ??= libraryAction('asset-context', {}, contextSchema)
    void contextRequest.current.then(current => {
      if (generation !== epoch.current) return
      setContext(current)
      // A retained URL/tab may still select group assets after leaving a group.
      // Normalize before mounting SharedAssets so it cannot issue a shared query.
      if (locationRef.current.section === 'shared' && !current.sharedAvailable) {
        void navigate({ ...locationRef.current, section: 'assets', path: '', search: '' }).catch(() => {
          if (generation === epoch.current) setError(messages(locale).assetOperationFailed)
        })
      }
    }).catch(() => { if (generation === epoch.current) { contextRequest.current = undefined; setError(messages(locale).assetLoadFailed) } })
  }, () => undefined, () => {
    ++epoch.current; contextRequest.current = undefined; setContext(null); setError(''); setBusy(false); setImporting(false); setCreating(null)
  }), [])
  async function upload(file?: File) {
    if (!file) return
    const assertCurrent = captureViewScope(), path = location.path
    if (file.size > 25 * 1024 * 1024) { setError(t.assetUploadLimit); return }
    await run(async () => {
      const buffer = await file.arrayBuffer(); assertCurrent()
      success.parse(await requestHost('executeFileAction', { actionKey: 'asset-upload', input: { path }, file: { name: file.name, type: file.type, size: file.size, buffer } }))
      assertCurrent(); invalidatePickerCache()
    })
  }
  async function create() {
    const assertCurrent = captureViewScope()
    await run(async () => {
      if (creating === 'folder') await libraryAction('asset-folder', { path: location.path, name: name.trim() }, z.object({ path: z.string() }))
      else {
        const saved = await libraryAction('save', { manifest: { schema: 'xpert.live-dashboard', id: createId.current, title: name.trim(), bindings: [], controls: [], charts: [], tables: [] }, expectedVersionId: null, expectedRevision: 0 }, dashboardSummarySchema)
        assertCurrent(); setCreating(null); invalidatePickerCache(); await openDashboard(saved); return
      }
      assertCurrent(); setCreating(null); invalidatePickerCache()
    })
  }
  function startCreate(kind: 'folder' | 'dashboard') { setName(''); setError(''); createId.current = createSecureUuid(); setCreating(kind) }
  const rootName = context?.currentProject?.name ?? t.assetPersonal
  const go = (next: Partial<AssetLocation>) => void run(() => navigate({ ...locationRef.current, ...next }))
  return <main className="asset-library"><div className="asset-library-inner">
    <header className="asset-heading"><div className="asset-heading-title"><h1>{t.assetTitle}</h1><span className="asset-project-name" title={rootName}>{rootName}</span></div>
      <div className="asset-actions">
        <Button variant="outline" size="icon" aria-label={t.refresh} title={t.refresh} disabled={busy} onClick={() => {
          invalidatePickerCache()
          if (!context) { contextRequest.current = undefined; void run(async () => { const current = await libraryAction('asset-context', {}, contextSchema); setContext(current) }) }
        }}><RefreshCw/></Button>
        {context?.access.canEdit && <>
          {context.currentProject && <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}><Upload/>{t.assetUpload}</Button>}
          <DropdownMenu><DropdownMenuTrigger asChild><Button disabled={busy}><Plus/>{t.assetNew}<ChevronDown/></Button></DropdownMenuTrigger><DropdownMenuContent align="end">
            {!location.path && <DropdownMenuItem onSelect={() => startCreate('dashboard')}><ChartNoAxesCombined/>{t.newDashboard}</DropdownMenuItem>}
            {context.currentProject && <DropdownMenuItem onSelect={() => startCreate('folder')}><Folder/>{t.assetNewFolder}</DropdownMenuItem>}
            {!location.path && <DropdownMenuItem onSelect={() => setImporting(true)}><Upload/>{t.importDashboard}</DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => void run(() => openLibrary('data'))}><FileSpreadsheet/>{t.libMyData}</DropdownMenuItem>
          </DropdownMenuContent></DropdownMenu>
        </>}
      </div>
      <input ref={input} hidden type="file" onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; void upload(file) }}/>
    </header>
    <nav className="asset-scope-nav" aria-label={t.assetScopes}>
      <Button variant="ghost" aria-current={location.section === 'assets' ? 'page' : undefined} onClick={() => go({ section: 'assets', path: '', search: '' })}><span>{rootName}</span></Button>
      <Button variant="ghost" aria-current={location.section === 'projects' ? 'page' : undefined} onClick={() => go({ section: 'projects', path: '', search: '' })}>{t.assetProjects}</Button>
      {context?.sharedAvailable && <Button variant="ghost" aria-current={location.section === 'shared' ? 'page' : undefined} onClick={() => go({ section: 'shared', path: '', search: '' })}>{t.discoveryShared}</Button>}
    </nav>
    {location.path && <div className="asset-location">
      <nav className="asset-breadcrumbs" aria-label={t.assetLocation}>
        {location.path && <Button variant="ghost" size="icon" aria-label={t.libBack} onClick={() => go({ path: location.path.split('/').slice(0, -1).join('/'), search: '' })}><ArrowLeft/></Button>}
        <Button variant="ghost" onClick={() => go({ path: '', search: '' })}>{location.section === 'projects' ? t.assetProjects : location.section === 'shared' ? t.discoveryShared : rootName}</Button>
        {location.path.split('/').filter(Boolean).map((part, index, parts) => <React.Fragment key={index}><ChevronRight className="size-3"/><Button variant="ghost" aria-current={index === parts.length - 1 ? 'page' : undefined} onClick={() => go({ path: parts.slice(0, index + 1).join('/'), search: '' })}>{part}</Button></React.Fragment>)}
      </nav>
    </div>}
    <div className="asset-toolbar">
      {location.section !== 'shared' && <label className="asset-search"><Search/><Input aria-label={t.assetSearch} placeholder={t.assetSearch} value={location.search} onChange={event => { const next = { ...locationRef.current, search: event.target.value }; locationRef.current = next; setLocation(next) }} onBlur={() => { void navigate(locationRef.current).catch(() => setError(t.assetOperationFailed)) }} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); go({ search: event.currentTarget.value }) } }}/></label>}
      <div className="asset-layout" aria-label={t.assetLayout}>
        <Button variant="ghost" size="icon" aria-label={t.assetList} aria-pressed={location.layout === 'list'} onClick={() => go({ layout: 'list' })}><List/></Button>
        <Button variant="ghost" size="icon" aria-label={t.assetGrid} aria-pressed={location.layout === 'grid'} onClick={() => go({ layout: 'grid' })}><Table2/></Button>
      </div>
    </div>
    {error && <div role="alert" className="asset-error">{error}</div>}
    {!context && !error && <p role="status">{t.loading}</p>}
    {context && <AssetContents context={context} location={location} t={t} busy={busy} go={go} run={run} openDashboard={openDashboard}/>}
    {importing && <ImportDialog t={t} onClose={() => setImporting(false)} onImported={async id => { setImporting(false); invalidatePickerCache(); await openDashboard({ artifactId: id }) }}/ >}
    {creating && <Dialog open onOpenChange={open => { if (!open && !busy) setCreating(null) }}><DialogContent><DialogHeader><DialogTitle>{creating === 'folder' ? t.assetNewFolder : t.newDashboard}</DialogTitle><DialogDescription>{creating === 'folder' ? t.assetFolderHint : t.assetNewDashboardHint}</DialogDescription></DialogHeader>
      <Input autoFocus value={name} aria-label={t.assetName} placeholder={t.assetName} maxLength={180} disabled={busy} onChange={event => setName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && name.trim() && !busy) { event.preventDefault(); void create() } }}/>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}<DialogFooter><Button variant="outline" disabled={busy} onClick={() => setCreating(null)}>{t.cancel}</Button><Button disabled={busy || !name.trim()} onClick={() => void create()}>{busy ? t.loading : t.assetCreate}</Button></DialogFooter>
    </DialogContent></Dialog>}
  </div></main>
}

function AssetContents({ context, location, t, busy, go, run, openDashboard }: {
  context: Context; location: AssetLocation; t: Copy; busy: boolean; go: (next: Partial<AssetLocation>) => void;
  run: (work: () => Promise<void>) => Promise<void>; openDashboard: (item: Dashboard) => Promise<void>
}) {
  const project = context.currentProject
  const dashboards = useAssetPage('dashboards', dashboardPickerPageSchema, { search: location.search }, location.section === 'assets' && !location.path)
  const files = useAssetPage('asset-files', assetFilesPageSchema, { search: location.search, path: location.path }, location.section === 'assets' && !!project)
  const projects = useAssetPage('projects', dashboardProjectsSchema, { search: location.search }, location.section === 'projects')
  const [deleting, setDeleting] = React.useState<Dashboard | null>(null)
  const folders = files.items.filter(item => item.kind === 'directory')
  const fileItems = files.items.filter(item => item.kind === 'file')
  const switchProject = (id: string) => void run(async () => { await libraryCommand(WORKBENCH_NAVIGATION_OPEN_COMMAND, { target: 'assistant.project', projectId: id, viewKey: DASHBOARD_VIEW_KEY, parameters: {} }) })
  const openFile = (file: AssetFile) => void run(async () => {
    const assertCurrent = captureViewScope()
    const grant = z.object({ url: z.string().url(), fileName: z.string(), mimeType: z.string().optional() }).parse(await requestHost('requestFileAccess', { fileKey: `asset/${file.path}`, purpose: 'preview' }))
    assertCurrent(); await libraryCommand(WORKBENCH_FILE_OPEN_COMMAND, { name: grant.fileName, url: grant.url, mimeType: grant.mimeType, size: file.size })
  })
  if (location.section === 'projects') return <section aria-label={t.assetProjects}>
    <p className="asset-section-hint">{t.assetProjectsHint}</p>
    <AssetColumns layout={location.layout} t={t}/>
    <AssetGroup title={t.assetProjects} count={projects.items.length} hasMore={projects.hasMore} layout={location.layout}>
      {projects.items.map(item => <AssetCard key={item.id} title={item.name} kind="project" layout={location.layout} t={t} disabled={busy} onOpen={() => switchProject(item.id)}/>)}
    </AssetGroup>
    <PageStatus state={projects} t={t}/>{!projects.loading && !projects.failed && !projects.items.length && <Empty t={t} search={!!location.search}/>}</section>
  if (location.section === 'shared' && project && context.sharedAvailable) return <SharedAssets projectId={project.id} layout={location.layout} t={t} run={run}/>
  const count = dashboards.items.length + fileItems.length
  return <>
    <section aria-label={t.assetAll}>
      <AssetColumns layout={location.layout} t={t}/>
      {!!dashboards.items.length && <AssetGroup title={t.assetDashboards} count={dashboards.items.length} hasMore={dashboards.hasMore} layout={location.layout}>
        {dashboards.items.map(item => <AssetCard key={item.artifactId} preview={!item.isEmpty ? item.draftRevision && context.access.canReadDraft ? { artifactId: item.artifactId, draftRevision: item.draftRevision } : item.versionId ? { artifactId: item.artifactId, versionId: item.versionId } : undefined : undefined} title={item.title ?? t.title} kind="dashboard" status={item.isDraft ? t.draft : item.isEmpty ? t.unsaved : t.published} updatedAt={item.updatedAt} layout={location.layout} t={t} disabled={busy} onOpen={() => void run(() => openDashboard(item))} onDelete={item.canDelete && item.draftRevision ? () => setDeleting(item) : undefined}/>)}
      </AssetGroup>}
      {!!folders.length && <AssetGroup key={`folders:${location.path}`} title={t.assetFolders} count={folders.length} layout={location.layout}>
        {folders.map(folder => <AssetCard key={folder.path} title={folder.name} kind="folder" updatedAt={folder.updatedAt} layout={location.layout} t={t} disabled={busy} onOpen={() => go({ path: folder.path, search: '' })}/>)}
      </AssetGroup>}
      {!!fileItems.length && <AssetGroup key={`files:${location.path}`} title={t.assetFiles} count={fileItems.length} layout={location.layout}>
        {fileItems.map(file => <AssetCard key={file.path} title={file.name} kind={/\.(csv|xlsx?|parquet|json|tsv)$/i.test(file.name) ? 'data' : 'file'} detail={formatSize(file.size)} updatedAt={file.updatedAt} layout={location.layout} t={t} disabled={busy} onOpen={() => openFile(file)}/>)}
      </AssetGroup>}
      {!location.path && <PageStatus state={dashboards} t={t}/>} {!!project && <PageStatus state={files} t={t}/>}
      {!count && !folders.length && !dashboards.loading && !files.loading && !dashboards.failed && !files.failed && <Empty t={t} search={!!location.search} onExplore={() => void run(() => openLibrary('explore'))}/>}
    </section>
    {deleting && <AlertDialog open onOpenChange={open => { if (!open && !busy) setDeleting(null) }}><AlertDialogContent><AlertDialogTitle>{t.deleteDashboard}</AlertDialogTitle><AlertDialogDescription>{deleting.title}<br/>{t.assetDeleteHint}</AlertDialogDescription><AlertDialogFooter><AlertDialogCancel disabled={busy}>{t.cancel}</AlertDialogCancel><Button variant="destructive" disabled={busy} onClick={() => void run(async () => { const assertCurrent = captureViewScope(); await libraryAction('delete', { artifactId: deleting.artifactId, expectedRevision: deleting.draftRevision, confirmed: true }, z.unknown()); assertCurrent(); setDeleting(null); invalidatePickerCache() })}>{t.deleteDashboard}</Button></AlertDialogFooter></AlertDialogContent></AlertDialog>}
  </>
}

function AssetColumns({ layout, t }: { layout: AssetLocation['layout']; t: Copy }) {
  return layout === 'list' && <div className="asset-columns" aria-hidden="true"><span>{t.assetName}</span><span>{t.assetType}</span><span>{t.assetStatus}</span><span>{t.assetUpdated}</span><span/></div>
}
function AssetGroup({ title, count, hasMore, layout, children }: { title: string; count: number; hasMore?: boolean; layout: AssetLocation['layout']; children: React.ReactNode }) {
  return <details className="asset-group" open><summary><ChevronDown/><h2>{title}</h2><span className="asset-group-count">({count}{hasMore ? '+' : ''})</span></summary>
    <div className={layout === 'list' ? 'asset-list' : 'asset-grid'}>{children}</div>
  </details>
}
function AssetCard({ preview, title, kind, status, detail, updatedAt, layout = 'list', t, disabled, onOpen, onDelete }: {
  preview?: ThumbnailInput; title: string; kind: 'dashboard' | 'data' | 'file' | 'folder' | 'project'; status?: string; detail?: string; updatedAt?: string;
  layout?: AssetLocation['layout']; t: Copy; disabled?: boolean; onOpen: () => void; onDelete?: () => void
}) {
  const descriptionId = React.useId()
  const Icon = kind === 'dashboard' ? ChartNoAxesCombined : kind === 'data' ? FileSpreadsheet : kind === 'folder' || kind === 'project' ? Folder : FileText
  const label = kind === 'dashboard' ? t.assetDashboard : kind === 'data' ? t.assetDataFile : kind === 'folder' ? t.assetFolder : kind === 'project' ? t.assetProject : t.assetFile
  const updated = date(updatedAt)
  return <article className={`asset-card asset-kind-${kind}${preview && layout === 'grid' ? ' asset-has-preview' : ''}`}>
    <Button variant="ghost" className={layout === 'grid' ? 'asset-card-open' : 'asset-list-row'} disabled={disabled} onClick={onOpen} aria-label={kind === 'folder' ? `${title} ${label}` : title} aria-describedby={descriptionId}>
      {preview && layout === 'grid' && <AssetThumbnail input={preview} label={t.assetPreview} pending={t.assetPreviewLoading} unavailable={t.assetPreviewUnavailable}/>}
      <span className="asset-item-name"><span className="asset-item-icon"><Icon/></span><span className="asset-item-label"><strong title={title}>{title}</strong>{detail && <small>{detail}</small>}</span></span>
      <span className="asset-item-type">{label}</span>
      <span className="asset-item-status">{status ? <span className="asset-status-badge">{status}</span> : '—'}</span>
      <span className="asset-item-date">{updated ? <time dateTime={updatedAt}>{updated}</time> : '—'}</span>
      <span aria-hidden="true"/>
    </Button>
    <span id={descriptionId} className="sr-only">{[label, status, detail, updated].filter(Boolean).join(' · ')}</span>
    {onDelete && <DropdownMenu><DropdownMenuTrigger asChild><Button className="asset-card-menu" size="icon" variant="ghost" aria-label={`${t.assetActions} ${title}`}><MoreHorizontal/></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={onDelete}><Trash2/>{t.deleteDashboard}</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
  </article>
}
function PageStatus({ state, t }: { state: { loading: boolean; failed: boolean; hasMore: boolean; loadMore: () => void }; t: Copy }) {
  return <>{state.loading && <p role="status" className="py-5 text-sm text-muted-foreground">{t.loading}</p>}{state.failed && <div className="asset-error" role="alert">{t.assetLoadFailed} <Button variant="outline" onClick={state.loadMore}>{t.refresh}</Button></div>}{!state.loading && !state.failed && state.hasMore && <Button variant="outline" className="mt-6" onClick={state.loadMore}>{t.loadMore}</Button>}</>
}
function Empty({ t, search, onExplore }: { t: Copy; search: boolean; onExplore?: () => void }) { return <div className="asset-empty"><Folder/><h2>{search ? t.assetNoMatch : t.assetEmpty}</h2><p>{search ? t.assetSearchHint : t.assetEmptyHint}</p>{!search && onExplore && <Button variant="outline" onClick={onExplore}>{t.libExplore}<ChevronRight/></Button>}</div> }
function SharedAssets({ projectId, layout, t, run }: { projectId: string; layout: AssetLocation['layout']; t: Copy; run: (work: () => Promise<void>) => Promise<void> }) {
  const result = useDashboardDiscovery(projectId, 'shared')
  return <section aria-label={t.discoveryShared}><p className="asset-section-hint">{t.discoverySharedHint}</p><AssetColumns layout={layout} t={t}/>
    {!!result.items.length && <AssetGroup title={t.assetDashboards} count={result.items.length} hasMore={!!result.cursor} layout={layout}>{result.items.map(item => <AssetCard key={item.resource.id} title={item.title} kind="dashboard" status={t.discoveryReadOnly} layout={layout} t={t} onOpen={() => void run(() => libraryCommand('workbench.resource.open', item.resource))}/>)}</AssetGroup>}
    <PageStatus state={{ ...result, hasMore: !!result.cursor }} t={t}/>{!result.loading && !result.failed && !result.items.length && <div className="asset-empty"><Folder/><p>{t.discoveryNoShares}</p></div>}</section>
}
function date(value?: string) { return value && Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat(i18n.getLocale(), { month: 'short', day: 'numeric' }).format(new Date(value)) : '' }
function formatSize(value: number) { return value < 1024 ? `${value} B` : value < 1024 * 1024 ? `${(value / 1024).toFixed(1)} KB` : `${(value / 1024 / 1024).toFixed(1)} MB` }
