import { copy } from './i18n'
import { DashboardDataSourceService } from './data-source.service'
import { connectionInspectSchema, connectionRegisterSchema, sourceUseSchema, dataUploadSchema } from './data-source.schema'
import { BadRequestException, ForbiddenException } from '@nestjs/common'
import { ViewExtensionProvider, type IXpertViewExtensionProvider, type XpertViewFileActionFile } from '@xpert-ai/plugin-sdk'
import { analyticsDiscoveryRequestSchema, analyticsQueryRequestSchema } from '@xpert-ai/plugin-sdk/analytics'
import { PermissionsEnum, WORKBENCH_NAVIGATION_OPEN_COMMAND, type XpertExtensionViewManifest, type XpertResolvedViewHostContext, type XpertViewActionRequest, type XpertViewQuery, type XpertViewFileAccessRequest } from '@xpert-ai/contracts'
import { DashboardService, PLUGIN_NAME } from './dashboard.service'
import { DashboardDatasetService } from './dataset.service'
import { libraryPages, libraryQuerySchema, datasetSaveSchema, datasetTargetSchema, datasetDeleteSchema, type LibraryPage } from './library.schema'
import { dashboardRemoteEntry } from './remote-entry'
import { dashboardIcon } from './dashboard-icon'
import { FEATURE } from './view.provider'
import { z } from 'zod/v3'
import { LibraryCatalogService } from './library/catalog.service'
import { LibraryTransfersService } from './library/transfers.service'
import { assetSchema } from './library/resource-contract'
import { executeResourceAction, resourceActions, resourceFileActions } from './library/actions'
import { LibraryTemplateExecutionService } from './library/template-execution.service'
import { LibraryTaskPreparationService } from './library/task-preparation.service'
import { prepareTemplateSchema, prepareTaskSchema, prepareBuiltinTaskSchema, executionTargetSchema } from './library/execution-contract'

import { LibraryBuiltinComponentsService, prepareComponentSchema } from './library/builtin-components.service'
import { LibraryBuiltinThemesService, prepareThemeSchema } from './library/builtin-themes.service'
import { LibraryBuiltinTemplatesService, builtinTemplateKeySchema, prepareBuiltinTemplateSchema } from './library/builtin-templates.service'
import { LibraryBuiltinTasksService } from './library/builtin-tasks.service'
import { LibraryDirectoryService } from './library/directory.service'
import { directoryQuerySchema } from './library/directory-contract'

export const LIBRARY_PROVIDER = 'live-dashboard-library'
const titles = { explore: copy('view.explore'), templates: copy('view.templates'), data: copy('view.data') }
const actions = ['data-connections', 'data-inspect', 'data-register', 'data-use-source', 'data-use-dataset', 'data-upload', 'resource-directory', 'discover', 'preview-query', 'dataset-open', 'dataset-save', 'dataset-preview', 'dataset-delete', 'dashboard-bindings'] as const
function assertPage(key: string): asserts key is LibraryPage { if (!libraryPages.some(page => page === key)) throw new BadRequestException('DASHBOARD_VIEW_UNSUPPORTED') }

// View Host authorizes the project. A restricted request can only render built-in previews.
function isPublicCatalog(context: XpertResolvedViewHostContext) {
  if (!context.hostState?.restricted) return false
  if (context.hostType !== 'agent' || context.runtimeScope || !context.organizationId ||
    typeof context.hostState.publicProjectId !== 'string' || !context.hostState.publicProjectId)
    throw new ForbiddenException('DASHBOARD_ACCESS_DENIED')
  return true
}

/**
 * @beta Data-view manifests and action contracts may change incompatibly during
 * beta; consumers must not assume stable view keys, actions or payload formats.
 */
@ViewExtensionProvider(LIBRARY_PROVIDER)
export class DashboardLibraryViewProvider implements IXpertViewExtensionProvider {
  constructor(private readonly dashboards: DashboardService, private readonly library: DashboardDatasetService,
    private readonly resources: LibraryCatalogService, private readonly transfers: LibraryTransfersService,
    private readonly execution: LibraryTemplateExecutionService, private readonly tasks: LibraryTaskPreparationService, private readonly directory: LibraryDirectoryService, private readonly builtinTasks: LibraryBuiltinTasksService, private readonly builtinTemplates: LibraryBuiltinTemplatesService, private readonly builtinThemes: LibraryBuiltinThemesService, private readonly builtinComponents: LibraryBuiltinComponentsService, private readonly dataSources: DashboardDataSourceService) {}
  supports(context: XpertResolvedViewHostContext) { return context.hostType === 'agent' }
  getViewManifests(context: XpertResolvedViewHostContext, slot: string): XpertExtensionViewManifest[] {
    if (!this.supports(context) || !['agent.workbench','agent.workbench.fixed','agent.workbench.main'].includes(slot)) return []
    const readOnly = isPublicCatalog(context)
    const navigationEnabled = context.capabilities?.features?.includes(FEATURE) === true
    const pages = readOnly ? libraryPages.filter(key => key !== 'data') : libraryPages
    return pages.map((key, index) => {
      const order = key === 'explore' ? 34 : 36 + index
      const manifest: XpertExtensionViewManifest = {
        key, title: titles[key], hostType: 'agent', slot, order, icon: dashboardIcon,
        activation: { projectResource: true, requiredFeatures: [FEATURE] },
        source: { provider: LIBRARY_PROVIDER, plugin: PLUGIN_NAME },
        ...(readOnly ? {
          access: { publicVisitor: 'allow' as const },
          actions: [{
            key: 'resource-directory', label: copy('operation.resource-directory'), actionType: 'invoke' as const,
            access: { publicVisitor: 'allow' as const }, requiredHostAccess: 'read' as const
          }]
        } : { refreshable: true }),
        workbench: { fixed: true, openMode: key === 'explore' && (readOnly || navigationEnabled) ? 'auto' : 'on-demand', menu: { enabled: readOnly || navigationEnabled, label: titles[key], icon: dashboardIcon, order } },
        view: { type: 'remote_component', runtime: 'react', protocolVersion: 1, component: { isolation: 'iframe', entry: key }, dataSource: { mode: 'platform' } },
        dataSource: { mode: 'platform', ...(readOnly ? {} : { querySchema: { supportsSelection: true, supportsParameters: true, supportsPagination: true, defaultPageSize: 30 } }), cache: { enabled: false } }
      }
      if (!readOnly) {
        manifest.clientCommands = [
          { key: WORKBENCH_NAVIGATION_OPEN_COMMAND },
          { key: 'assistant.composer.insert' },
          ...(key === 'data' ? ['platform.data-source.create', 'platform.data-source.edit', 'platform.data-source.types'].map(key => ({ key, permissions: [PermissionsEnum.DATA_SOURCE_EDIT] })) : [])
        ]
        manifest.fileAccess = { purposes: ['download'] }
        manifest.actions = [...actions, ...resourceActions].map(key => ({ key, label: copy(`operation.${key}`), actionType: 'invoke',
          ...((resourceFileActions.includes(key) || key === 'data-upload') ? { transport: 'file' as const } : {}) }))
      }
      return manifest
    })
  }
  getRemoteComponentEntry(context: XpertResolvedViewHostContext, entry: string) {
    assertPage(entry)
    const restricted = isPublicCatalog(context)
    if (restricted && entry === 'data') throw new ForbiddenException('DASHBOARD_ACCESS_DENIED')
    return dashboardRemoteEntry(restricted, entry)
  }
  async getViewData(context: XpertResolvedViewHostContext, key: string, query: XpertViewQuery) {
    assertPage(key)
    if (isPublicCatalog(context)) {
      if (key === 'data' || query.selectionId || Object.keys(query.parameters ?? {}).length)
        throw new ForbiddenException('DASHBOARD_ACCESS_DENIED')
      return { meta: { canEdit: false, sources: [], datasets: [], hasMore: false, page: 1 } }
    }
    const params = libraryQuerySchema.parse(query), access = await this.dashboards.access(context)
    if (key !== 'data') {
      const datasets = access.canEdit && key === 'templates' ? await this.library.list(context, params.page, params.pageSize) : { items: [], hasMore: false }
      return { meta: { canEdit: access.canEdit, sources: [], datasets: datasets.items, page: params.page, hasMore: datasets.hasMore } }
    }
    if (!access.canEdit) return { meta: { canEdit: false, sources: [], datasets: [], page: params.page, hasMore: false } }
    const canManageDataSources = context.permissions?.includes(PermissionsEnum.DATA_SOURCE_EDIT) === true
    const [sources, datasets, databases] = await Promise.all([this.dashboards.sources(context), this.library.list(context, params.page, params.pageSize, params.parameters?.search),
      canManageDataSources ? this.dataSources.databases(context) : []])
    const summaries = sources.map(item => {
      const database = databases.find(database => item.source.kind === 'data-source' && item.source.dataSourceId === database.id)
      return database ? { ...item, name: database.name } : item
    })
    for (const database of databases) if (!summaries.some(item => item.source.kind === 'data-source' && item.source.dataSourceId === database.id))
      summaries.push({ source: { kind: 'data-source', dataSourceId: database.id }, name: database.name, providers: [] })
    return { meta: { canEdit: true, canManageDataSources, sources: summaries, datasets: datasets.items, page: datasets.page, hasMore: datasets.hasMore } }
  }
  async executeViewAction(context: XpertResolvedViewHostContext, key: string, action: string, request: XpertViewActionRequest) {
    assertPage(key)
    if (isPublicCatalog(context)) {
      if (key === 'data' || action !== 'resource-directory') throw new ForbiddenException('DASHBOARD_ACCESS_DENIED')
      const query = directoryQuerySchema.parse(request.input)
      if (query.audience !== 'catalog' || !['example-task', 'analysis-template', 'visual-theme', 'component'].includes(query.kind))
        throw new ForbiddenException('DASHBOARD_ACCESS_DENIED')
      const page = await this.directory.list(context, query)
      return {
        success: true,
        data: {
          ...page,
          // Public visitors may browse bundled catalog metadata only. Never expose
          // a tenant or organization release identifier in this surface.
          items: page.items.map(item => ({ ...item, releaseId: null, version: null }))
        },
        refresh: false
      }
    }
    if (action === 'resource-prepare-component') return { success: true, data: await this.builtinComponents.prepare(context, prepareComponentSchema.parse(request.input)), refresh: false }
    if (action === 'resource-prepare-theme') return { success: true, data: await this.builtinThemes.prepare(context, prepareThemeSchema.parse(request.input)), refresh: false }
    if (action === 'resource-directory') return { success: true, data: await this.directory.list(context, directoryQuerySchema.parse(request.input)), refresh: false }
    if (action === 'resource-builtin-template') return { success: true, data: await this.builtinTemplates.read(context, builtinTemplateKeySchema.parse(request.input).key), refresh: false }
    if (action === 'resource-prepare-builtin-template') return { success: true, data: await this.builtinTemplates.prepare(context, prepareBuiltinTemplateSchema.parse(request.input)), refresh: false }
    if (action === 'resource-open') {
      const input = z.object({ releaseId: z.string().uuid() }).strict().parse(request.input)
      const detail = await this.resources.read(context, input.releaseId)
      return { success: true, data: { ...detail, execution: await this.execution.availability(context, input.releaseId) }, refresh: false }
    }
    if (action === 'resource-prepare-builtin-task') {
      const input = prepareBuiltinTaskSchema.parse(request.input)
      return { success: true, data: await this.builtinTasks.prepare(context, input.key, input.requestId), refresh: false }
    }
    if (action === 'resource-prepare-task') {
      const input = prepareTaskSchema.parse(request.input)
      return { success: true, data: await this.tasks.prepare(context, input.releaseId, input.requestId), refresh: false }
    }
    if (action === 'resource-prepare-template') return { success: true,
      data: await this.tasks.prepareTemplate(context, prepareTemplateSchema.parse(request.input)), refresh: false }
    // Only the Agent may create instances, preserving middleware provider restrictions.
    if (action === 'resource-execution-status') return { success: true,
      data: await this.execution.status(context, executionTargetSchema.parse(request.input).executionId), refresh: false }
    if (resourceActions.some(key => key === action)) return { success: true,
      data: await executeResourceAction(this.resources, this.transfers, context, action, request.input), refresh: false }
    if (!(await this.dashboards.access(context)).canEdit) throw new ForbiddenException('DASHBOARD_DEFINITION_ACCESS_DENIED')
    let data: unknown
    switch (action) {
      case 'data-connections': z.object({}).strict().parse(request.input); data = await this.dataSources.connections(context); break
      case 'data-inspect': data = await this.dataSources.inspect(context, connectionInspectSchema.parse(request.input)); break
      case 'data-register': data = await this.dataSources.register(context, connectionRegisterSchema.parse(request.input)); break
      case 'data-use-source': data = await this.dataSources.useSource(context, sourceUseSchema.parse(request.input)); break
      case 'data-use-dataset': data = await this.dataSources.useDataset(context, datasetTargetSchema.parse(request.input).artifactId); break
      case 'discover': data = await this.dashboards.discover(context, analyticsDiscoveryRequestSchema.parse(request.input)); break
      case 'preview-query': data = await this.dashboards.preview(context, analyticsQueryRequestSchema.parse(request.input)); break
      case 'dataset-open': data = await this.library.open(context, datasetTargetSchema.parse(request.input).artifactId); break
      case 'dataset-save': data = await this.library.save(context, datasetSaveSchema.parse(request.input)); break
      case 'dataset-preview': data = await this.library.preview(context, datasetTargetSchema.parse(request.input).artifactId); break
      case 'dataset-delete': { const input = datasetDeleteSchema.parse(request.input); data = await this.library.remove(context, input.artifactId, input.expectedRevision); break }
      case 'dashboard-bindings': {
        const input = z.union([datasetTargetSchema, z.object({}).strict()]).parse(request.input)
        data = 'artifactId' in input ? (await this.dashboards.open(context, input.artifactId)).manifest : await this.dashboards.listPage(context, 1, 100)
        break
      }
      default: throw new BadRequestException('DASHBOARD_ACTION_UNSUPPORTED')
    }
    return { success: true, data, refresh: false }
  }
  async executeViewFileAction(context: XpertResolvedViewHostContext, key: string, action: string,
    request: XpertViewActionRequest, file: XpertViewFileActionFile) {
    if (isPublicCatalog(context)) throw new ForbiddenException('DASHBOARD_ACCESS_DENIED')
    assertPage(key)
    if (action === 'data-upload') return { success: true, data: await this.dataSources.upload(context, dataUploadSchema.parse(request.input).requestId, file), refresh: false }
    if (action === 'resource-import') {
      const input = z.object({ mode: z.enum(['reuse', 'copy']), requestId: z.string().uuid() }).strict().parse(request.input)
      return { success: true, data: await this.transfers.prepare(context, file.buffer, input.mode, input.requestId), refresh: false }
    }
    if (action === 'resource-upload-asset') return { success: true,
      data: await this.resources.upload(context, assetSchema.parse(request.input), file.buffer), refresh: false }
    throw new BadRequestException('DASHBOARD_ACTION_UNSUPPORTED')
  }
  async resolveViewFile(context: XpertResolvedViewHostContext, key: string, request: XpertViewFileAccessRequest) {
    if (isPublicCatalog(context)) throw new ForbiddenException('DASHBOARD_ACCESS_DENIED')
    assertPage(key)
    if (request.purpose !== 'download' || !request.fileKey.startsWith('library-v2/')) throw new ForbiddenException('LIBRARY_RESOURCE_DENIED')
    return this.transfers.exportFile(context, z.string().uuid().parse(request.fileKey.slice('library-v2/'.length)))
  }
}
