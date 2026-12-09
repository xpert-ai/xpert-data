import { BadRequestException, ForbiddenException, Inject, Injectable } from '@nestjs/common'
import type { XpertResolvedViewHostContext } from '@xpert-ai/contracts'
import { ContentResourcesRuntimeCapability, ProjectAccessRuntimeCapability, ProjectFilesRuntimeCapability, WorkspaceFilesRuntimeCapability, XPERT_RUNTIME_CAPABILITIES_TOKEN, type RuntimeCapabilityRegistry, type XpertViewFileActionFile } from '@xpert-ai/plugin-sdk'
import type { z } from 'zod/v3'
import { projectId } from './dashboard.service'
import { assetFilesQuerySchema, assetFolderInputSchema, assetNameSchema, assetPathSchema } from './asset-library.schema'

/** A UI adapter over existing Project file APIs. No new storage, grants or file relocation. */
@Injectable()
export class AssetLibraryService {
  constructor(@Inject(XPERT_RUNTIME_CAPABILITIES_TOKEN) private readonly runtime: RuntimeCapabilityRegistry) {}
  private async scope(context: XpertResolvedViewHostContext, write = false) {
    const id = projectId(context)
    if (context.hostType !== 'agent' || !id || !context.tenantId || !context.organizationId || !context.userId) throw new ForbiddenException('ASSET_PROJECT_REQUIRED')
    const actor = { tenantId: context.tenantId, organizationId: context.organizationId, userId: context.userId }
    const api = this.runtime.require(ProjectAccessRuntimeCapability)
    const access = await api.assertAssistant({ actor, projectId: id, assistantId: context.hostId })
    if (write) { await api.assertEdit({ actor, projectId: id }); if (access.archived) throw new ForbiddenException('DASHBOARD_ACCESS_DENIED') }
    return { actor, projectId: id }
  }
  async list(context: XpertResolvedViewHostContext, input: z.infer<typeof assetFilesQuerySchema>) {
    const scope = await this.scope(context)
    const [entries, coverage] = await Promise.all([
      this.runtime.require(ProjectFilesRuntimeCapability).list({ ...scope, path: input.path, depth: 1 }),
      this.runtime.require(ContentResourcesRuntimeCapability).catalog.coverage(scope)
    ])
    const prefix = input.path ? input.path + '/' : ''
    const items = entries.filter(item => assetPathSchema.safeParse(item.path).success && item.path.startsWith(prefix) &&
      !!item.path.slice(prefix.length) && !item.path.slice(prefix.length).includes('/') &&
      !coverage.some(owner => item.path === owner.path || owner.recursive && item.path.startsWith(owner.path + '/')))
      .map(item => ({ ...item, name: item.path.slice(prefix.length) }))
      .filter(item => item.name.toLocaleLowerCase().includes(input.search.toLocaleLowerCase()))
      .sort((a, b) => Number(b.kind === 'directory') - Number(a.kind === 'directory') || a.name.localeCompare(b.name))
    const offset = (input.page - 1) * 48
    return { items: items.slice(offset, offset + 48), page: input.page, hasMore: offset + 48 < items.length }
  }
  async folder(context: XpertResolvedViewHostContext, input: z.infer<typeof assetFolderInputSchema>) {
    const scope = await this.scope(context, true)
    const path = [input.path, input.name].filter(Boolean).join('/')
    await this.runtime.require(ProjectFilesRuntimeCapability).mkdir({ ...scope, path })
    return { path }
  }
  async upload(context: XpertResolvedViewHostContext, path: string, file: XpertViewFileActionFile) {
    const scope = await this.scope(context, true)
    if (!file.buffer.length || file.buffer.length > 25 * 1024 * 1024) throw new BadRequestException('ASSET_FILE_TOO_LARGE')
    const name = assetNameSchema.parse(file.originalname)
    const destination = [path, name].filter(Boolean).join('/')
    // Create-only CAS; a same-name file is never silently replaced.
    await this.runtime.require(ProjectFilesRuntimeCapability).write({ ...scope, path: destination, buffer: file.buffer, expectedHash: null })
    return { path: destination }
  }
  async open(context: XpertResolvedViewHostContext, path: string) {
    const scope = await this.scope(context)
    // A new permission check on every open. Do not cache signed file URLs in the gallery.
    const file = await this.runtime.require(WorkspaceFilesRuntimeCapability).resolveFile({ ...scope.actor, catalog: 'projects', projectId: scope.projectId, filePath: path })
    const extension = file.name.split('.').at(-1)?.toLowerCase() ?? ''
    const types: Record<string, string> = { csv: 'text/csv', tsv: 'text/tab-separated-values', json: 'application/json', txt: 'text/plain', md: 'text/markdown', pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xls: 'application/vnd.ms-excel' }
    const mimeType = file.mimeType ?? types[extension] ?? 'application/octet-stream'
    return { reference: { ...scope.actor, source: 'platform.workspace.files' as const, catalog: 'projects' as const, projectId: scope.projectId, scopeId: scope.projectId, filePath: path, workspacePath: path, originalName: file.name, mimeType, size: file.size },
      fileName: file.name, mimeType, size: file.size }
  }
}
