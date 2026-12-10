import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import type { XpertResolvedViewHostContext } from '@xpert-ai/contracts'
import { DashboardService, projectId } from '../dashboard.service'
import { DashboardSaveRequests } from '../save-requests'
import { LibraryExecutionRecord } from './entities'
import { LibraryExecutionResolution } from './execution-resolution'
import { sha256 } from './resource-json'

const scopeHash = (context: XpertResolvedViewHostContext) => sha256(Buffer.from(JSON.stringify({ hostType: context.hostType,
  hostId: context.hostId, projectId: projectId(context) ?? null })))

/** @beta Read receipts from previously submitted template executions. */
@Injectable()
export class LibraryTemplateExecutionService {
  constructor(@InjectRepository(LibraryExecutionRecord) private readonly executions: Repository<LibraryExecutionRecord>,
    private readonly resolution: LibraryExecutionResolution,
    private readonly saves: DashboardSaveRequests, private readonly dashboards: DashboardService) {}

  availability(context: XpertResolvedViewHostContext, id: string) { return this.resolution.availability(context, id) }

  async status(context: XpertResolvedViewHostContext, id: string) {
    const actor = await this.resolution.catalog.actor(context)
    const execution = await this.executions.findOneBy({ id, ...actor })
    if (!execution || execution.scopeHash !== scopeHash(context)) throw new ForbiddenException('LIBRARY_EXECUTION_DENIED')
    if (!execution.saveRequestId) throw new BadRequestException('LIBRARY_EXECUTION_NOT_SUBMITTED')
    if (execution.result?.state === 'succeeded') {
      await this.dashboards.open(context, execution.result.dashboard!.artifactId)
      return { executionId: id, ...execution.result }
    }
    try {
      const result = await this.saves.get(context, execution.saveRequestId)
      await this.executions.update({ id, ...actor }, { result })
      return { executionId: id, ...result }
    } catch (error) {
      if (!(error instanceof Error) || !error.message.includes('DASHBOARD_SAVE_REQUEST_UNAVAILABLE')) throw error
      const dashboard = await this.dashboards.savedRequestReceipt(context, execution.manifestId, execution.saveRequestId, 0)
      if (!dashboard) throw new BadRequestException('LIBRARY_EXECUTION_RECEIPT_EXPIRED')
      const result = { requestId: execution.saveRequestId, state: 'succeeded' as const, stage: 'saved', completed: 1, total: 1,
        terminal: true, dashboard, nextAction: 'report_result', cursor: sha256(Buffer.from(JSON.stringify(dashboard))) }
      await this.executions.update({ id, ...actor }, { result })
      return { executionId: id, ...result }
    }
  }
}
