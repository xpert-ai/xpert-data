import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { BadRequestException, ConflictException, Injectable } from '@nestjs/common'
import type { XpertResolvedViewHostContext } from '@xpert-ai/contracts'
import blueprints from './catalog-blueprints.json'
import { decodePackage } from './archive'
import { LibraryCatalogService } from './catalog.service'
import { LibraryTransfersService } from './transfers.service'
import { LibraryTaskPreparationService } from './task-preparation.service'

/** Explicit user action installs only the selected bundled graph into the caller's private library. */
@Injectable()
export class LibraryBuiltinTasksService {
  constructor(private readonly catalog: LibraryCatalogService, private readonly transfers: LibraryTransfersService,
    private readonly tasks: LibraryTaskPreparationService) {}

  async prepare(context: XpertResolvedViewHostContext, key: string, requestId: string) {
    const actor = await this.catalog.actor(context, true)
    const entry = blueprints.find(item => item.kind === 'example-task' && item.key === key)
    if (!entry) throw new BadRequestException('LIBRARY_BUILTIN_TASK_UNKNOWN')
    const bytes = await readFile(join(__dirname, '../../builtin-tasks', `${entry.key}.zip`)), archive = decodePackage(bytes)
    const root = archive.roots[0]
    if (archive.roots.length !== 1 || root.logicalId !== entry.logicalId) throw new BadRequestException('LIBRARY_BUILTIN_TASK_INVALID')
    const find = () => this.catalog.versions.findOneBy({ ...actor, logicalId: root.logicalId, version: root.version, state: 'ready' })
    let installed = await find()
    if (!installed) {
      // Reuse the durable, scoped import transaction and conflict checks. No publish or overwrite.
      const prepared = await this.transfers.prepare(context, bytes, 'reuse', requestId)
      await this.transfers.commit(context, prepared.importId)
      installed = await find()
    }
    if (!installed || installed.sha256 !== root.sha256) throw new ConflictException('LIBRARY_VERSION_CONFLICT')
    // Existing preparation validates the whole dependency graph and copies data into the active scope.
    return this.tasks.prepare(context, installed.id, requestId)
  }
}
