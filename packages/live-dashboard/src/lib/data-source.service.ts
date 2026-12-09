import { BadRequestException, ForbiddenException, Inject, Injectable } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { PermissionsEnum, type XpertResolvedViewHostContext } from '@xpert-ai/contracts'
import { AnalyticsDefinitionAuthoringCapability, DataSourceRuntimeCapability, WorkspaceFilesRuntimeCapability, XPERT_RUNTIME_CAPABILITIES_TOKEN,
  type AnalyticsAuthoringScope, type RuntimeCapabilityRegistry, type XpertViewFileActionFile } from '@xpert-ai/plugin-sdk'
import type { z } from 'zod/v3'
import { DashboardService, projectId } from './dashboard.service'
import { DashboardDatasetService } from './dataset.service'
import { connectionInspectSchema, connectionRegisterSchema, sourceUseSchema } from './data-source.schema'
import { assetPathSchema } from './asset-library.schema'
import { workspaceScope } from './library/dataset-binding.service'
import { inspectDataFile } from './data-file'

/** UI authoring over public Analytics capabilities. Credentials stay with their owning host connection. */
@Injectable()
export class DashboardDataSourceService {
  constructor(private readonly dashboards: DashboardService, private readonly datasets: DashboardDatasetService,
    @Inject(XPERT_RUNTIME_CAPABILITIES_TOKEN) private readonly runtime: RuntimeCapabilityRegistry) {}
  private async authorize(context: XpertResolvedViewHostContext) {
    if (!(await this.dashboards.access(context)).canEdit) throw new ForbiddenException('DASHBOARD_DEFINITION_ACCESS_DENIED')
  }
  private async scope(context: XpertResolvedViewHostContext): Promise<AnalyticsAuthoringScope> {
    await this.authorize(context)
    if (!context.workspaceId || !context.organizationId || context.hostType !== 'agent') throw new BadRequestException('ANALYTICS_ASSISTANT_SCOPE_REQUIRED')
    const files = this.runtime.require(WorkspaceFilesRuntimeCapability)
    return { actor: { tenantId: context.tenantId, organizationId: context.organizationId, userId: context.userId },
      workspaceId: context.workspaceId, xpertId: context.assistant?.currentId ?? context.hostId, files: {
        resolveRuntimeReference: async locator => {
          // A View has no Agent runtime. Resolve only a relative file in its trusted Project scope.
          const id = projectId(context)
          if (!id || typeof locator !== 'string') throw new BadRequestException('DATA_PROJECT_FILE_REQUIRED')
          const filePath = assetPathSchema.refine(Boolean).parse(locator.replace(/^\/workspace\//, ''))
          return files.resolveRuntimeReference({ ...workspaceScope(context), source: 'platform.workspace.files', filePath, workspacePath: filePath })
        }, resolveFile: ref => files.resolveFile(ref), readBuffer: ref => files.readBuffer(ref)
      } }
  }
  async databases(context: XpertResolvedViewHostContext) {
    await this.authorize(context)
    if (!context.organizationId || !context.permissions?.includes(PermissionsEnum.DATA_SOURCE_EDIT) || !context.permissions.includes(PermissionsEnum.DATA_SOURCE_VIEW)) return []
    return this.runtime.require(DataSourceRuntimeCapability).list({ tenantId: context.tenantId, organizationId: context.organizationId, userId: context.userId })
  }
  async connections(context: XpertResolvedViewHostContext) {
    return this.runtime.require(AnalyticsDefinitionAuthoringCapability).catalog(await this.scope(context))
  }
  async inspect(context: XpertResolvedViewHostContext, input: z.infer<typeof connectionInspectSchema>) {
    const { input: parameters, ...selection } = input
    return this.runtime.require(AnalyticsDefinitionAuthoringCapability).inspect(await this.scope(context), selection, parameters)
  }
  async register(context: XpertResolvedViewHostContext, input: z.infer<typeof connectionRegisterSchema>) {
    return this.runtime.require(AnalyticsDefinitionAuthoringCapability).register(await this.scope(context), input)
  }
  async upload(context: XpertResolvedViewHostContext, requestId: string, file: XpertViewFileActionFile) {
    const scope = await this.scope(context)
    if (!projectId(context)) throw new BadRequestException('DATA_PROJECT_FILE_REQUIRED')
    if (!(await this.runtime.require(AnalyticsDefinitionAuthoringCapability).catalog(scope)).some(item => item.providerId === 'file.table' && item.connectionKey === 'workspace')) throw new BadRequestException('DATA_FILE_PROVIDER_REQUIRED')
    const name = (file.originalname ?? '').split(/[\\/]/).at(-1) ?? ''
    const result = inspectDataFile(file.buffer, name), hash = createHash('sha256').update(file.buffer).digest('hex')
    const format = name.toLowerCase().endsWith('.csv') ? 'csv' : 'json'
    const written = await this.runtime.require(WorkspaceFilesRuntimeCapability).writeRuntimeBuffer({ ...workspaceScope(context),
      folder: `data/imports/${requestId}`, fileName: `${hash}.${format}`, buffer: file.buffer, mimeType: format === 'csv' ? 'text/csv' : 'application/json' })
    await this.authorize(context)
    return { ...result, path: written.reference.filePath, definition: { ...result.definition, path: written.reference.filePath } }
  }
  async useSource(context: XpertResolvedViewHostContext, input: z.infer<typeof sourceUseSchema>) {
    await this.authorize(context)
    const source = (await this.dashboards.sources(context)).find(item => JSON.stringify(item.source) === JSON.stringify(input.source) && item.providers.some(provider => provider.id === input.providerId))
    if (!source) throw new ForbiddenException('DATA_SOURCE_UNAVAILABLE')
    await this.dashboards.discover(context, { ...input, request: {} })
    return { text: JSON.stringify({ name: source.name, ...input }), workspaceFiles: [], skillNames: ['live-dashboard'] }
  }
  async useDataset(context: XpertResolvedViewHostContext, artifactId: string) {
    await this.authorize(context)
    const record = await this.datasets.open(context, artifactId)
    await this.dashboards.preview(context, { binding: record.definition.binding, controls: record.definition.controls })
    if ((await this.datasets.open(context, artifactId)).revision !== record.revision) throw new BadRequestException('DASHBOARD_DATASET_CONFLICT')
    return { text: JSON.stringify({ artifactId, revision: record.revision, ...record.definition }), workspaceFiles: [], skillNames: ['live-dashboard'] }
  }
}
