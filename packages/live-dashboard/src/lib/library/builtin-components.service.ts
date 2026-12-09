import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable
} from '@nestjs/common'
import type { XpertResolvedViewHostContext } from '@xpert-ai/contracts'
import {
  WorkspaceFilesRuntimeCapability,
  XPERT_RUNTIME_CAPABILITIES_TOKEN,
  type RuntimeCapabilityRegistry
} from '@xpert-ai/plugin-sdk'
import { z } from 'zod/v3'
import blueprints from './catalog-blueprints.json'
import { decodePackage, reference } from './archive'
import { LibraryCatalogService } from './catalog.service'
import { LibraryTransfersService } from './transfers.service'
import { workspaceScope } from './dataset-binding.service'
import { taskDraftV2Schema } from './execution-contract'
import { sha256 } from './resource-json'

export const prepareComponentSchema = z.union([
  z
    .object({ key: z.string().min(1).max(100), requestId: z.string().uuid() })
    .strict(),
  z
    .object({ releaseId: z.string().uuid(), requestId: z.string().uuid() })
    .strict()
])
@Injectable()
export class LibraryBuiltinComponentsService {
  constructor(
    private readonly catalog: LibraryCatalogService,
    private readonly transfers: LibraryTransfersService,
    @Inject(XPERT_RUNTIME_CAPABILITIES_TOKEN)
    private readonly runtime: RuntimeCapabilityRegistry
  ) {}
  async prepare(
    context: XpertResolvedViewHostContext,
    raw: z.input<typeof prepareComponentSchema>
  ) {
    const input = prepareComponentSchema.parse(raw),
      actor = await this.catalog.actor(context, true)
    let releaseId: string
    if ('key' in input) {
      if (
        !blueprints.some(
          (item) => item.kind === 'component' && item.key === input.key
        )
      )
        throw new BadRequestException('LIBRARY_BUILTIN_COMPONENT_UNKNOWN')
      const bytes = await readFile(
          join(__dirname, '../../builtin-components', `${input.key}.zip`)
        ),
        archive = decodePackage(bytes)
      const component = archive.resources[0]
      if (
        archive.resources.length !== 1 ||
        archive.roots.length !== 1 ||
        component?.kind !== 'component' ||
        component.catalogKey !== input.key ||
        archive.roots[0].sha256 !== reference(component).sha256
      )
        throw new BadRequestException('LIBRARY_BUILTIN_COMPONENT_INVALID')
      const find = () =>
        this.catalog.versions.findOneBy({
          ...actor,
          logicalId: component.logicalId,
          version: component.version,
          state: 'ready'
        })
      let installed = await find()
      if (!installed) {
        const prepared = await this.transfers.prepare(
          context,
          bytes,
          'reuse',
          input.requestId
        )
        await this.transfers.commit(context, prepared.importId)
        installed = await find()
      }
      if (!installed || installed.sha256 !== reference(component).sha256)
        throw new ConflictException('LIBRARY_VERSION_CONFLICT')
      releaseId = installed.id
    } else releaseId = input.releaseId
    const { document } = await this.catalog.resolve(context, releaseId)
    if (document.kind !== 'component')
      throw new BadRequestException('LIBRARY_COMPONENT_REQUIRED')
    const instructions = [
      'Add this component to the dashboard identified by the conversation and current selection. If no target or analysis task is identified, ask which dashboard to edit. Never create an unrelated demo.',
      'Open the existing dashboard and inspect its current HTML and Binding output fields. Map the component roles to actual field IDs. Preserve existing data sources, calculations, theme, filters, permissions and content.',
      'Read the component guide, config and source files before integrating. The component renders supplied rows only; connect its update/error/destroy methods to the existing page SDK lifecycle. Do not embed demo rows or bypass completeness checks.',
      'Filter components emit typed changes; map them to authorized existing Binding parameters. A missing required field is a data requirement, never permission to fabricate it.',
      'Validate and save a draft using the normal dashboard tools. Do not auto-send, publish or overwrite other dashboards.'
    ]
    const recipe = Buffer.from(
      JSON.stringify(
        {
          schema: 'xpert.library.component-recipe',
          version: 1,
          releaseId,
          component: reference(document),
          title: document.title,
          content: document.content,
          instructions
        },
        null,
        2
      )
    )
    const files: { name: string; buffer: Buffer; mimeType: string }[] = [
      {
        name: 'component-recipe.json',
        buffer: recipe,
        mimeType: 'application/json'
      }
    ]
    if (document.content.renderer === 'live-dashboard.html') {
      const archive = await this.catalog.exportPackage(context, [releaseId])
      const names = {
        script: 'component.js',
        style: 'component.css',
        config: 'component-config.json',
        guide: 'component-guide.md'
      }
      for (const [role, id] of Object.entries(document.content.files)) {
        const asset = document.assets.find((a) => a.id === id),
          bytes = asset && archive.blobs.get(asset.sha256)
        if (!asset || !bytes || sha256(bytes) !== asset.sha256)
          throw new BadRequestException('LIBRARY_COMPONENT_ASSET_MISSING')
        files.push({
          name: names[role as keyof typeof names],
          buffer: bytes,
          mimeType: role === 'config' ? 'application/json' : 'text/plain'
        })
      }
    }
    const folder = `dashboards/library-components/${input.requestId}/${sha256(
        recipe
      )}`,
      workspaceFiles = []
    for (const file of files) {
      const written = await this.runtime
        .require(WorkspaceFilesRuntimeCapability)
        .writeRuntimeBuffer({
          ...workspaceScope(context),
          folder,
          fileName: file.name,
          buffer: file.buffer,
          mimeType: file.mimeType
        })
      workspaceFiles.push({
        path: written.workspacePath,
        name: file.name,
        mimeType: file.mimeType,
        size: file.buffer.length
      })
    }
    await this.catalog.resolve(context, releaseId)
    await this.catalog.actor(context, true)
    return taskDraftV2Schema.parse({
      text: document.title,
      workspaceFiles,
      skillNames: ['live-dashboard']
    })
  }
}
