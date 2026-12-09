import { Logger } from '@nestjs/common'
import type { RunnableConfig } from '@langchain/core/runnables'
import type { ConversationResourceCard, XpertResolvedViewHostContext } from '@xpert-ai/contracts'
import { emitResourceCard, type ContentEditorResolution } from '@xpert-ai/plugin-sdk'
import { z } from 'zod/v3'
import { dashboardNavigationTarget } from './dashboard-navigation'
import { dashboardIcon } from './dashboard-icon'
import type { DashboardService } from './dashboard.service'

type DashboardCard = { artifactId: string; title: string } & (
  { state: 'draft'; revision: number } | { state: 'published'; versionNumber: number; versionId?: string }
)
const logger = new Logger('DashboardResourceCard')
type DocumentNavigation = Pick<ContentEditorResolution, 'viewKey' | 'selectionId' | 'parameters'>

/** Snapshot only. Opening a draft resolves current state; explicit historical reads pin a version. */
export function dashboardResourceCard(scope: XpertResolvedViewHostContext, saved: DashboardCard, navigation: DocumentNavigation): ConversationResourceCard {
  const target = dashboardNavigationTarget(scope, true)
  if (navigation.viewKey !== target.viewKey || navigation.selectionId !== saved.artifactId || !z.string().uuid().safeParse(navigation.parameters?.contentId).success)
    throw new Error('DASHBOARD_DOCUMENT_NAVIGATION_INVALID')
  return {
    resource: { namespace: 'live_dashboard', type: 'live-dashboard', id: saved.artifactId, artifactId: saved.artifactId },
    title: saved.title,
    description: saved.state === 'draft' ? `Dashboard · Draft r${saved.revision}` : `Dashboard · v${saved.versionNumber}`,
    icon: { type: dashboardIcon.type, value: dashboardIcon.value },
    open: {
      ...target, selectionId: saved.artifactId,
      parameters: { ...navigation.parameters, ...(saved.state === 'published' && saved.versionId ? { versionId: saved.versionId } : { mode: 'draft' }) }
    }
  }
}

export async function emitDashboardCard(scope: XpertResolvedViewHostContext, saved: DashboardCard, config: RunnableConfig | undefined, service: Pick<DashboardService, 'documentNavigation'>) {
  try {
    const navigation = await service.documentNavigation(scope, saved.artifactId)
    await emitResourceCard(dashboardResourceCard(scope, saved, navigation), config)
    return { status: 'emitted' as const }
  } catch {
    logger.warn('Dashboard operation succeeded; resource card delivery failed')
    return { status: 'unavailable' as const }
  }
}
