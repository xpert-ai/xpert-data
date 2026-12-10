import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { BadRequestException, ConflictException, Injectable } from '@nestjs/common'
import type { XpertResolvedViewHostContext } from '@xpert-ai/contracts'
import { z } from 'zod/v3'
import blueprints from './catalog-blueprints.json'
import { decodePackage, reference } from './archive'
import { LibraryCatalogService } from './catalog.service'
import { LibraryTransfersService } from './transfers.service'
import { LibraryTaskPreparationService } from './task-preparation.service'
import { prepareTemplateSchema } from './execution-contract'

export const builtinTemplateKeySchema = z.object({ key: z.string().min(1).max(100) }).strict()
export const prepareBuiltinTemplateSchema = prepareTemplateSchema.omit({ releaseId: true }).extend({ key: builtinTemplateKeySchema.shape.key }).strict()

/** Bundled resources are previewed without writes and imported privately only on Prepare. */
@Injectable()
export class LibraryBuiltinTemplatesService {
  constructor(private readonly catalog: LibraryCatalogService, private readonly transfers: LibraryTransfersService,
    private readonly tasks: LibraryTaskPreparationService) {}
  private async bundle(key: string) {
    const entry = blueprints.find(item => item.kind === 'analysis-template' && item.key === key)
    if (!entry) throw new BadRequestException('LIBRARY_BUILTIN_TEMPLATE_UNKNOWN')
    const bytes = await readFile(join(__dirname, '../../builtin-templates', `${entry.key}.zip`)), archive = decodePackage(bytes)
    const root = archive.resources.find(item => item.logicalId === entry.logicalId)
    if (archive.roots.length !== 1 || root?.kind !== 'analysis-template' || archive.roots[0].sha256 !== reference(root).sha256)
      throw new BadRequestException('LIBRARY_BUILTIN_TEMPLATE_INVALID')
    return { bytes, archive, root }
  }
  async read(context: XpertResolvedViewHostContext, key: string) {
    await this.catalog.actor(context)
    const { root } = await this.bundle(key)
    return { document: root, capabilities: { canExport: false, canPublish: false, canWithdraw: false, reasons: [] },
      execution: { canPrepareTemplate: true, canPrepareTask: false, reasons: [] } }
  }
  async prepare(context: XpertResolvedViewHostContext, raw: z.input<typeof prepareBuiltinTemplateSchema>) {
    const input = prepareBuiltinTemplateSchema.parse(raw), actor = await this.catalog.actor(context, true)
    const { bytes, root } = await this.bundle(input.key)
    const find = () => this.catalog.versions.findOneBy({ ...actor, logicalId: root.logicalId, version: root.version, state: 'ready' })
    let installed = await find()
    if (!installed) {
      const prepared = await this.transfers.prepare(context, bytes, 'reuse', input.requestId)
      await this.transfers.commit(context, prepared.importId)
      installed = await find()
    }
    if (!installed || installed.sha256 !== reference(root).sha256) throw new ConflictException('LIBRARY_VERSION_CONFLICT')
    let inputs = input.inputs
    if (!inputs) {
      const demo = root.dependencies.find(item => item.alias === 'demo' && item.kind === 'public-dataset')
      const row = demo && await this.catalog.versions.findOneBy({ ...actor, logicalId: demo.logicalId, version: demo.version, state: 'ready' })
      if (!row || row.sha256 !== demo!.sha256) throw new ConflictException('LIBRARY_VERSION_CONFLICT')
      inputs = root.content.inputSlots.map(slot => ({ slot: slot.key, mapping: Object.fromEntries(slot.fields.map(field => [field.role, field.role])),
        source: { type: 'library' as const, releaseId: row.id } }))
    }
    return this.tasks.prepareTemplate(context, { releaseId: installed.id, requestId: input.requestId,
      title: input.inputs ? input.title : `${input.title} · Demo`, parameters: input.parameters, inputs, themeReleaseId: input.themeReleaseId })
  }
}
