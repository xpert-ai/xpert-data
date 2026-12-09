import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common'
import type { XpertResolvedViewHostContext } from '@xpert-ai/contracts'
import { WorkspaceFilesRuntimeCapability, XPERT_RUNTIME_CAPABILITIES_TOKEN, type RuntimeCapabilityRegistry } from '@xpert-ai/plugin-sdk'
import { z } from 'zod/v3'
import designs from './builtin-theme-designs.json'
import { decodePackage, reference } from './archive'
import { LibraryCatalogService } from './catalog.service'
import { LibraryTransfersService } from './transfers.service'
import { workspaceScope } from './dataset-binding.service'
import { taskDraftV2Schema } from './execution-contract'
import { themeStyles } from './theme-design'
import { sha256 } from './resource-json'

export const prepareThemeSchema = z.union([
  z.object({ key: z.string().min(1).max(100), requestId: z.string().uuid() }).strict(),
  z.object({ releaseId: z.string().uuid(), requestId: z.string().uuid() }).strict()
])

@Injectable()
export class LibraryBuiltinThemesService {
  constructor(private readonly catalog: LibraryCatalogService, private readonly transfers: LibraryTransfersService,
    @Inject(XPERT_RUNTIME_CAPABILITIES_TOKEN) private readonly runtime: RuntimeCapabilityRegistry) {}

  async prepare(context: XpertResolvedViewHostContext, raw: z.input<typeof prepareThemeSchema>) {
    const input = prepareThemeSchema.parse(raw), actor = await this.catalog.actor(context, true)
    let releaseId: string
    if ('key' in input) {
      if (!designs.some(item => item.key === input.key)) throw new BadRequestException('LIBRARY_BUILTIN_THEME_UNKNOWN')
      const bytes = await readFile(join(__dirname, '../../builtin-themes', `${input.key}.zip`)), archive = decodePackage(bytes)
      const theme = archive.resources[0]
      if (archive.resources.length !== 1 || archive.roots.length !== 1 || theme?.kind !== 'visual-theme' || theme.catalogKey !== input.key || archive.roots[0].sha256 !== reference(theme).sha256)
        throw new BadRequestException('LIBRARY_BUILTIN_THEME_INVALID')
      const find = () => this.catalog.versions.findOneBy({ ...actor, logicalId: theme.logicalId, version: theme.version, state: 'ready' })
      let installed = await find()
      if (!installed) {
        const prepared = await this.transfers.prepare(context, bytes, 'reuse', input.requestId)
        await this.transfers.commit(context, prepared.importId)
        installed = await find()
      }
      if (!installed || installed.sha256 !== reference(theme).sha256) throw new ConflictException('LIBRARY_VERSION_CONFLICT')
      releaseId = installed.id
    } else releaseId = input.releaseId
    const { document } = await this.catalog.resolve(context, releaseId)
    if (document.kind !== 'visual-theme') throw new BadRequestException('LIBRARY_THEME_REQUIRED')
    const instructions = [
      'Apply this selected visual theme to the dashboard requested in the conversation. Do not send, publish, replace data or create an unrelated demo.',
      'When instantiating an analysis template, set themeReleaseId on dashboard_instantiate_template to the releaseId below. Merge it into the prepared template recipe; keep its other arguments and input mappings.',
      'For an existing dashboard, first open its current definition. Preserve all Dataset/Binding IDs, permissions, queries, filters, calculations and runtime lifecycle. Change presentation only, and save a draft through the normal validation/save tools.',
      'HTML themes use the analysis-v1 semantic markup contract. For compatible HTML, apply the provided stylesheet and html data-visual-theme attribute. For other authored HTML, adapt the presentation deliberately using these design values; do not assume arbitrary class names match.',
      'If the conversation does not identify a dashboard or analysis task, ask which dashboard to style. A theme alone is not an analysis template.'
    ]
    const recipe = Buffer.from(JSON.stringify({ schema: 'xpert.library.theme-recipe', version: 1, releaseId,
      theme: reference(document), title: document.title, content: document.content, instructions }, null, 2))
    const folder = `dashboards/library-themes/${input.requestId}/${sha256(recipe)}`
    const files = [{ name: 'theme-recipe.json', buffer: recipe, mimeType: 'application/json' }]
    if (document.content.renderer === 'live-dashboard.html') files.push({ name: 'theme.css', buffer: Buffer.from(themeStyles(document.content.design)), mimeType: 'text/css' })
    const workspaceFiles = []
    for (const item of files) {
      const file = await this.runtime.require(WorkspaceFilesRuntimeCapability).writeRuntimeBuffer({ ...workspaceScope(context), folder,
        fileName: item.name, buffer: item.buffer, mimeType: item.mimeType })
      workspaceFiles.push({ path: file.workspacePath, name: item.name, mimeType: item.mimeType, size: item.buffer.length })
    }
    await this.catalog.resolve(context, releaseId)
    await this.catalog.actor(context, true)
    return taskDraftV2Schema.parse({ text: document.title, workspaceFiles, skillNames: ['live-dashboard'] })
  }
}
