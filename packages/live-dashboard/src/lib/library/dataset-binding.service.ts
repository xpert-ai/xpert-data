import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common'
import type { XpertResolvedViewHostContext } from '@xpert-ai/contracts'
import { WorkspaceFilesRuntimeCapability, XPERT_RUNTIME_CAPABILITIES_TOKEN, type RuntimeCapabilityRegistry } from '@xpert-ai/plugin-sdk'
import { projectId } from '../dashboard.service'
import { DashboardDatasetService } from '../dataset.service'
import { LibraryCatalogService } from './catalog.service'
import type { TemplateInput } from './execution-contract'
import type { LibraryDataset } from './execution-resolution'

export function workspaceScope(context: XpertResolvedViewHostContext) {
  const project = projectId(context)
  // The host resolves the published Assistant's shared/user-isolated policy; do not force a private volume.
  return { ...(project ? { catalog: 'projects' as const, projectId: project } : { catalog: 'xperts' as const }),
    tenantId: context.tenantId, organizationId: context.organizationId, userId: context.userId, xpertId: context.hostId }
}

/** Copies selected data files and checks pinned dataset revisions before handing them to the Agent. */
@Injectable()
export class LibraryDatasetBindingService {
  constructor(private readonly catalog: LibraryCatalogService,
    private readonly datasets: DashboardDatasetService, @Inject(XPERT_RUNTIME_CAPABILITIES_TOKEN) private readonly runtime: RuntimeCapabilityRegistry) {}

  async copy(context: XpertResolvedViewHostContext, dataset: LibraryDataset, folder: string) {
    const descriptor = dataset.assets.find(asset => asset.id === dataset.content.dataAssetId)!
    const buffer = await this.catalog.files.read(await this.catalog.actor(context, true), descriptor)
    const file = await this.runtime.require(WorkspaceFilesRuntimeCapability).writeRuntimeBuffer({ ...workspaceScope(context), folder,
      fileName: `${dataset.logicalId}-${descriptor.sha256}.${dataset.content.format}`, buffer, mimeType: descriptor.mimeType })
    return { file, descriptor, buffer }
  }
  /** Retry authorization does not rewrite files or register definitions again. */
  async authorizeInput(context: XpertResolvedViewHostContext, input: TemplateInput) {
    if (input.source.type === 'library') {
      if ((await this.catalog.resolve(context, input.source.releaseId)).document.kind !== 'public-dataset') throw new BadRequestException('LIBRARY_DATASET_REQUIRED')
    } else {
      const record = await this.datasets.open(context, input.source.artifactId)
      if (record.revision !== input.source.revision) throw new ConflictException('DASHBOARD_DATASET_CONFLICT')
      return record
    }
  }
}
