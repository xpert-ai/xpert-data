import { copy } from './i18n'
import { DashboardThumbnailService } from './thumbnail.service'
import { thumbnailInputSchema } from './thumbnail.schema'
import { createHash } from 'node:crypto'
import { DashboardSaveRequests, saveRequestSchema, waitSaveRequestSchema } from './save-requests'
import { DashboardProjectsService, projectSearchSchema } from './projects.service'
import { dashboardSearchSchema } from './projects.schema'
import { BadRequestException, ForbiddenException, Optional } from '@nestjs/common'
import { z } from 'zod/v3'
import type { XpertExtensionViewManifest, XpertResolvedViewHostContext, XpertViewActionRequest, XpertViewQuery, XpertViewFileAccessRequest } from '@xpert-ai/contracts'
import { WORKBENCH_FILE_OPEN_COMMAND, ARTIFACT_PRESENTATION_OPEN_COMMAND, ASSISTANT_COMPOSER_INSERT_COMMAND, ASSISTANT_CHAT_SEND_MESSAGE_COMMAND, ASSISTANT_CONTEXT_SET_COMMAND, WORKBENCH_NAVIGATION_OPEN_COMMAND } from '@xpert-ai/contracts'
import { ViewExtensionProvider, type IXpertViewExtensionProvider, type XpertViewFileActionFile } from '@xpert-ai/plugin-sdk'
import { DashboardService, PLUGIN_NAME, dashboardViewMode } from './dashboard.service'
import { dashboardRemoteEntry } from './remote-entry'
import { DashboardSharingService, shareInput, shareRecipientsInput } from './sharing.service'
import { groupGrantAction } from './group-sharing'
import { querySchema, queryBindingSchema, saveSchema } from './dashboard.schema'
import { DASHBOARD_MUTATION_TOOLS } from './dashboard-receipt'
import { dashboardNavigationSchema, dashboardNavigationTarget } from './dashboard-navigation'
import { DASHBOARD_PROJECT_TYPE, dashboardApp } from './project'
import { dashboardIcon } from './dashboard-icon'
import { publicDashboardManifest } from './dashboard-sources'
import { DashboardArchiveService, importInputSchema, importBrowseSchema } from './archive.service'
import { dashboardDiscoveryQuerySchema } from './dashboard-discovery.schema'
import { AssetLibraryService } from './asset-library.service'
import { assetFilesQuerySchema, assetFolderInputSchema, assetFileInputSchema, assetUploadInputSchema } from './asset-library.schema'

export const DOCUMENT_VIEW_KEY = 'dashboard'
export const VIEW_KEY = 'live-dashboard'
export const VIEW_PROVIDER = 'live-dashboard'
export const FEATURE = 'live_dashboard'

function usesProjectLibrary(context: XpertResolvedViewHostContext) {
  return context.hostType === 'project' || context.runtimeScope?.projectId != null ||
    (context.application?.pluginName === PLUGIN_NAME && context.application.appName === dashboardApp.name)
}

@ViewExtensionProvider(VIEW_PROVIDER)
export class DashboardViewProvider implements IXpertViewExtensionProvider {
  constructor(private readonly service: DashboardService, private readonly sharing: DashboardSharingService, private readonly projects: DashboardProjectsService, private readonly archives: DashboardArchiveService, @Optional() private readonly saves?: DashboardSaveRequests, @Optional() private readonly assets?: AssetLibraryService, @Optional() private readonly thumbnails?: DashboardThumbnailService) {}
  supports(context: XpertResolvedViewHostContext) { return context.hostType === 'agent' && !context.hostState?.restricted }
  getViewManifests(context: XpertResolvedViewHostContext, slot: string): XpertExtensionViewManifest[] {
    if (!this.supports(context) || !['agent.workbench', 'agent.workbench.fixed', 'agent.workbench.main'].includes(slot)) return []
    const navigationEnabled = context.capabilities?.features?.includes(FEATURE) === true
    const collection: XpertExtensionViewManifest = { key: VIEW_KEY, title: copy('view.assets'), hostType: context.hostType, slot, order: 35,
      icon: dashboardIcon, refreshable: true, activation: { projectResource: true, requiredFeatures: [FEATURE] },
      source: { provider: VIEW_PROVIDER, plugin: PLUGIN_NAME },
      workbench: { ...(usesProjectLibrary(context) ? { projectType: DASHBOARD_PROJECT_TYPE } : {}), fixed: true, openMode: 'on-demand', menu: { enabled: navigationEnabled, label: copy('view.assets'), icon: dashboardIcon, order: 35 } },
      view: { type: 'remote_component', runtime: 'react', protocolVersion: 1, component: { isolation: 'iframe', entry: VIEW_KEY }, dataSource: { mode: 'platform' } },
      dataSource: { mode: 'platform', querySchema: { supportsSelection: true, supportsParameters: true, supportsPagination: true, defaultPageSize: 50 }, cache: { enabled: false } },
      fileAccess: { purposes: ['download', 'preview'] },
      clientCommands: [{ key: WORKBENCH_FILE_OPEN_COMMAND }, { key: 'workbench.resource.open', label: copy('action.authorizedResource') }, { key: 'artifact.use-grants.manage', label: copy('action.manageGroup') }, { key: 'workbench.content.close' }, { key: 'workbench.content.status' }, { key: 'workbench.content.resolve' }, { key: ASSISTANT_CONTEXT_SET_COMMAND, label: copy('action.selectForAssistant') },
        { key: 'artifact.token-shares.manage', label: copy('action.manageTokens') },
        { key: ASSISTANT_COMPOSER_INSERT_COMMAND, label: copy('action.continueWithData') },
        { key: ASSISTANT_CHAT_SEND_MESSAGE_COMMAND, label: copy('action.askAssistant') },
        { key: ARTIFACT_PRESENTATION_OPEN_COMMAND, label: copy('action.sharedPage') },
        { key: WORKBENCH_NAVIGATION_OPEN_COMMAND, label: copy('action.open') }],
      hostEvents: { subscriptions: [{ key: 'dashboard-created', event: 'assistant.tool.completed',
        filter: { toolNames: DASHBOARD_MUTATION_TOOLS }, action: { type: 'forward', debounceMs: 0 } }] },
      actions: [
        ...['asset-context', 'asset-files', 'asset-folder', 'dashboard-thumbnail'].map(key => ({ key, label: copy('view.assets'), actionType: 'invoke' as const })),
        { key: 'asset-upload', label: copy('action.upload'), actionType: 'invoke', transport: 'file' },
        ...groupGrantAction.options.map(key => ({ key, label: copy('action.groupAccess'), actionType: 'invoke' as const })),
        { key: 'import-preview', label: copy('action.importFile'), actionType: 'invoke', transport: 'file' },
        ...['import-commit', 'import-discard', 'import-browse', 'save-wait', 'save-status'].map(key => ({ key, label: copy('action.import'), actionType: 'invoke' as const })),
        ...[
          { key: 'dashboards', label: copy('action.select') },
          { key: 'available-dashboards', label: copy('action.search') },
          { key: 'projects', label: copy('action.project') },
          { key: 'share-status', label: copy('action.shareStatus') },
          { key: 'share-recipients', label: copy('action.recipients') },
          { key: 'share', label: copy('action.teamShare') },
          { key: 'revoke-share', label: copy('action.revoke') }
        ].map(({ key, label }) => ({ key, label, actionType: 'invoke' as const, placement: 'toolbar' as const, inputSchema: { type: 'object' as const, properties: {}, additionalProperties: true } })),
        { key: 'delete', label: copy('action.delete'), actionType: 'invoke', placement: 'toolbar', inputSchema: { type: 'object', properties: {}, additionalProperties: true } },
        { key: 'publish', label: copy('action.publish'), actionType: 'invoke', placement: 'toolbar', inputSchema: { type: 'object', properties: {}, additionalProperties: true } },
        { key: 'save', label: copy('action.save'), actionType: 'invoke', placement: 'toolbar', inputSchema: { type: 'object', properties: {}, additionalProperties: true } },
        { key: 'restore-version', label: copy('action.restore'), actionType: 'invoke' },
        { key: 'query', label: copy('action.refresh'), actionType: 'invoke', placement: 'toolbar', inputSchema: { type: 'object', properties: {}, additionalProperties: true } },
        { key: 'query-binding', label: copy('action.queryBinding'), actionType: 'invoke', placement: 'toolbar', inputSchema: { type: 'object', properties: {}, additionalProperties: true } }
      ] }
    return [collection, { ...collection, key: DOCUMENT_VIEW_KEY, title: copy('view.dashboard'),
      workbench: { ...collection.workbench, fixed: true, openMode: 'on-demand', menu: { enabled: false } },
      view: { type: 'remote_component', runtime: 'react', protocolVersion: 1, component: { isolation: 'iframe', entry: DOCUMENT_VIEW_KEY }, dataSource: { mode: 'platform' } } }]
  }
  getRemoteComponentEntry(context: XpertResolvedViewHostContext, entry = VIEW_KEY) {
    if (!this.supports(context)) throw new ForbiddenException('DASHBOARD_ACCESS_DENIED')
    assertView(entry)
    // Older cards used the collection key for both the picker and the document.
    // Its selectionId and pinned version must reach the normal document loader.
    if (entry === VIEW_KEY && !usesProjectLibrary(context)) return dashboardRemoteEntry(false, 'personal')
    return dashboardRemoteEntry(false, undefined, entry === DOCUMENT_VIEW_KEY)
  }
  async getViewData(context: XpertResolvedViewHostContext, viewKey: string, query: XpertViewQuery) {
    if (!this.supports(context)) throw new ForbiddenException('DASHBOARD_ACCESS_DENIED')
    assertView(viewKey)
    const params = dashboardNavigationSchema.parse(query)
    const artifactId = params.artifactId
    if (viewKey === DOCUMENT_VIEW_KEY) {
      if (!artifactId) throw new BadRequestException('DASHBOARD_ID_REQUIRED')
      const read = await this.service.prepareDocumentView(context, artifactId, params)
      const [currentProject, { selectedDashboard, versions, saved }, sources] = await Promise.all([
        this.projects.current(context), read.document, read.sources
      ])
      const { access, mode } = read
      return { meta: { navigationTarget: dashboardNavigationTarget(context, true), access, mode, currentProject,
        dashboards: [], selectedDashboard, pagination: { page: 1, pageSize: 1, hasMore: false }, sources,
        ...(saved ? { saved: { ...saved, manifest: access.canEdit ? saved.manifest : publicDashboardManifest(saved.manifest) }, versions }
          : { notice: 'not_published' as const }) } }
    }
    const access = await this.service.access(context)
    const mode = dashboardViewMode(params, access)
    const pageRead = this.service.listPage(context, params.page, params.pageSize)
    const historyRead = artifactId ? this.service.history(context, artifactId) : undefined
    const needsCurrent = mode === 'published' && !params.versionId
    const [currentProject, page, selectedDashboard, versions, saved, sources] = await Promise.all([
      this.projects.current(context),
      pageRead,
      artifactId ? pageRead.then(page => page.items.find(item => item.artifactId === artifactId)
        ?? this.service.selectedSummary(context, artifactId)) : undefined,
      historyRead,
      artifactId ? (async () => {
        if (needsCurrent && !(await historyRead)?.some(version => version.current)) return undefined
        return this.service.openDocument(context, artifactId, params.versionId, params.draftRevision, mode)
      })() : undefined,
      access.canEdit ? this.service.sources(context) : []
    ])
    const unavailable = artifactId && needsCurrent && !versions?.some(version => version.current)
    return { meta: { navigationTarget: dashboardNavigationTarget(context, false), access, mode, currentProject,
      dashboards: page.items, selectedDashboard, pagination: { page: page.page, pageSize: page.pageSize, hasMore: page.hasMore },
      sources,
      ...(unavailable ? { notice: 'not_published' as const } : params.artifactId ? {
        saved: saved && { ...saved, manifest: access.canEdit ? saved.manifest : publicDashboardManifest(saved.manifest) }, versions } : {}) } }
  }
  async executeViewAction(context: XpertResolvedViewHostContext, viewKey: string, action: string, request: XpertViewActionRequest) {
    if (!this.supports(context)) throw new ForbiddenException('DASHBOARD_ACCESS_DENIED')
    assertView(viewKey)
    if (action === 'dashboard-thumbnail' && this.thumbnails) return { success: true, data: await this.thumbnails.request(context, thumbnailInputSchema.parse(request.input)), refresh: false }
    if (action === 'asset-context') {
      const [currentProject, access] = await Promise.all([this.projects.current(context), this.service.access(context)])
      // A Project is not a group. Only host discovery can verify the conversation's
      // group runtime and current membership; never infer it from client parameters.
      const sharedAvailable = !!(currentProject && context.runtimeScope?.conversationId &&
        (await this.service.availableResources(context, { origin: 'shared', limit: 1 })).sharedAvailable)
      return { success: true, data: { currentProject, access, sharedAvailable }, refresh: false }
    }
    if (action.startsWith('asset-')) {
      if (!this.assets) throw new BadRequestException('DASHBOARD_ACTION_UNSUPPORTED')
      const data = action === 'asset-files' ? await this.assets.list(context, assetFilesQuerySchema.parse(request.input))
        : action === 'asset-folder' ? await this.assets.folder(context, assetFolderInputSchema.parse(request.input))
        : undefined
      if (!data) throw new BadRequestException('DASHBOARD_ACTION_UNSUPPORTED')
      return { success: true, data, refresh: false }
    }
    const grantAction = groupGrantAction.safeParse(action)
    if (grantAction.success) return { success: true, data: await this.sharing.group(context, grantAction.data, request.input), refresh: false }
    if (action === 'save-wait' && this.saves) {
      const input = waitSaveRequestSchema.parse(request.input)
      return { success: true, data: await this.saves.wait(context, input.requestId, input.cursor), refresh: false }
    }
    if (action === 'save-status' && this.saves) return { success: true, data: await this.saves.get(context, saveRequestSchema.parse(request.input).requestId), refresh: false }
    if (action === 'import-commit') return { success: true, data: await this.archives.commit(context, importInputSchema.parse(request.input)), refresh: false }
    if (action === 'import-browse') return { success: true, data: await this.archives.browse(context, importBrowseSchema.parse(request.input)), refresh: false }
    if (action === 'import-discard') return { success: true, data: await this.archives.discard(context, z.object({ importId: z.string().uuid() }).strict().parse(request.input).importId), refresh: false }
    if (action === 'dashboards') {
      const parsed = dashboardSearchSchema.safeParse(request.input)
      if (!parsed.success) throw new BadRequestException('DASHBOARD_INVALID_PICKER_QUERY')
      const target = parsed.data.projectId ? await this.projects.pickerContext(context, parsed.data.projectId) : context
      const page = await this.service.searchPage(target, parsed.data)
      const access = await this.service.access(target)
      return { success: true, data: { ...page, canEdit: access.canEdit, mode: access.canReadDraft ? 'draft' : 'published' }, refresh: false }
    }
    if (action === 'available-dashboards') {
      const { projectId: selectedProject, ...input } = dashboardDiscoveryQuerySchema.parse(request.input)
      const currentProject = context.hostType === 'project' ? context.hostId : context.runtimeScope?.projectId
      const target = selectedProject && selectedProject !== currentProject
        ? await this.projects.pickerContext(context, selectedProject) : context
      return { success: true, data: await this.service.availableResources(target, input), refresh: false }
    }
    if (action === 'projects') return { success: true, data: await this.projects.list(context, projectSearchSchema.parse(request.input)), refresh: false }
    if (action === 'share-recipients') return { success: true, data: await this.sharing.recipients(context, shareRecipientsInput.parse(request.input)), refresh: false }
    if (action === 'share') return { success: true, data: await this.sharing.share(context, shareInput.parse(request.input)), refresh: false }
    if (action === 'share-status' || action === 'revoke-share') {
      const input = z.object({ artifactId: z.string().uuid(), versionId: z.string().uuid().optional() }).strict().parse(request.input)
      return { success: true, data: action === 'share-status' ? await this.sharing.inspect(context, input.artifactId, input.versionId) : await this.sharing.revoke(context, input.artifactId), refresh: false }
    }
    if (action === 'delete') {
      const parsed = z.object({ artifactId: z.string().uuid(), expectedRevision: z.number().int().positive(), confirmed: z.literal(true), projectId: z.string().uuid().optional() }).strict().safeParse(request.input)
      if (!parsed.success) throw new BadRequestException('DASHBOARD_DELETION_CONFIRMATION_REQUIRED')
      const input = parsed.data
      const target = input.projectId ? await this.projects.pickerContext(context, input.projectId) : context
      return { success: true, data: await this.service.trash(target, input.artifactId, input.expectedRevision), refresh: false }
    }
    if (action === 'publish') {
      const parsed = z.object({ artifactId: z.string().uuid(), expectedRevision: z.number().int().positive(),
        expectedCurrentVersionId: z.string().uuid().nullable(), confirmed: z.literal(true) }).strict().safeParse(request.input)
      if (!parsed.success) throw new BadRequestException('DASHBOARD_PUBLICATION_CONFIRMATION_REQUIRED')
      const input = parsed.data
      return { success: true, data: await this.service.publish(context, input.artifactId, input.expectedRevision, input.expectedCurrentVersionId), refresh: false }
    }
    if (action === 'restore-version') {
      const input = z.object({ artifactId: z.string().uuid(), versionId: z.string().uuid(),
        expectedRevision: z.number().int().nonnegative(), expectedCurrentVersionId: z.string().uuid().nullable() }).strict().parse(request.input)
      return { success: true, data: await this.service.restore(context, input.artifactId, input.versionId, input.expectedRevision, input.expectedCurrentVersionId), refresh: false }
    }
    if (action === 'save') {
      const input = saveSchema.parse(request.input)
      const data = this.saves && input.manifest.bindings.length > 8
        ? await this.saves.submit(context, input.manifest, input.expectedVersionId, input.expectedRevision, createHash('sha256').update(JSON.stringify(input)).digest('hex'))
        : await this.service.save(context, input.manifest, input.expectedVersionId, input.expectedRevision)
      return { success: true, data, refresh: false }
    }
    if (action === 'query') {
      const input = querySchema.parse(request.input)
      const result = await this.service.query(context, input.artifactId, input.versionId, input.controls, input.draftRevision)
      return { success: true, data: { datasets: result.datasets, failures: result.failures, ...('payload' in result ? { payload: result.payload } : {}) }, refresh: false }
    }
    if (action === 'query-binding') {
      const parsed = queryBindingSchema.safeParse(request.input)
      if (!parsed.success) throw new BadRequestException('DASHBOARD_INVALID_QUERY')
      const input = parsed.data
      return { success: true, data: await this.service.queryBinding(context, input.artifactId, input.versionId, input.bindingId, input.controls, input.draftRevision, input.cache), refresh: false }
    }
    throw new BadRequestException('DASHBOARD_ACTION_UNSUPPORTED')
  }
  async executeViewFileAction(context: XpertResolvedViewHostContext, viewKey: string, action: string, _request: XpertViewActionRequest, file: XpertViewFileActionFile) {
    if (!this.supports(context)) throw new ForbiddenException('DASHBOARD_ACCESS_DENIED')
    assertView(viewKey)
    if (action === 'asset-upload' && this.assets) return { success: true, data: await this.assets.upload(context, assetUploadInputSchema.parse(_request.input).path, file), refresh: false }
    if (action !== 'import-preview') throw new BadRequestException('DASHBOARD_ACTION_UNSUPPORTED')
    return { success: true, data: await this.archives.prepare(context, file.buffer), refresh: false }
  }
  async resolveViewFile(context: XpertResolvedViewHostContext, viewKey: string, request: XpertViewFileAccessRequest) {
    if (!this.supports(context)) throw new ForbiddenException('DASHBOARD_ACCESS_DENIED')
    assertView(viewKey)
    if (request.fileKey.startsWith('asset/') && this.assets) return this.assets.open(context, assetFileInputSchema.parse({ path: request.fileKey.slice(6) }).path)
    if (request.purpose !== 'download') throw new ForbiddenException('DASHBOARD_ACTION_UNSUPPORTED')
    return this.archives.exportFile(context, request.fileKey)
  }
}
function assertView(key: string) { if (key !== VIEW_KEY && key !== DOCUMENT_VIEW_KEY) throw new BadRequestException('DASHBOARD_VIEW_UNSUPPORTED') }
