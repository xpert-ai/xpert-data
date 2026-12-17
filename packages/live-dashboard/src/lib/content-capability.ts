import { copy, dashboardMessages } from './i18n'
import { Injectable } from '@nestjs/common'
import { ModelFeature, type TXpertTeamDraft } from '@xpert-ai/contracts'
import { RequestContext, AssistantCapabilityProvider, applyAssistantMiddleware, hasAssistantMiddleware, type IAssistantCapabilityProvider, type AssistantCapabilityApplyContext } from '@xpert-ai/plugin-sdk'
import { dashboardIcon } from './dashboard-icon'

/** Optional tool composition; installing a View never silently enables these tools. */
@Injectable()
@AssistantCapabilityProvider('live-dashboard')
export class DashboardCapability implements IAssistantCapabilityProvider {
  readonly key = 'live-dashboard'
  readonly icon = dashboardIcon
  readonly availableForBlankAssistant = true
  readonly supportsQuickCreation = true
  readonly requiredModelFeatures = [ModelFeature.TOOL_CALL]
  readonly label = copy('capability.label')
  readonly description = copy('capability.description')
  readonly guide = {
    category: 'project' as const,
    examples: [{ prompt: copy('capability.prompt'), result: copy('capability.result') }],
    usageNotes: copy('capability.notes')
  }
  isEnabled(draft: TXpertTeamDraft) { return hasAssistantMiddleware(draft, 'LiveDashboard') }
  async check() { return { available: true } }
  async apply({ draft }: AssistantCapabilityApplyContext) {
    const messages = dashboardMessages(RequestContext.getLanguageCode())
    applyAssistantMiddleware(draft, { provider: 'ProjectMiddleware', key: 'Capability_Project', title: messages['capability.projects'], instructions: '', preserveToolConcurrency: true })
    applyAssistantMiddleware(draft, { provider: 'LiveDashboard', key: 'Capability_DashboardCapability', title: messages['capability.label'], instructions: 'Maintain live dashboard definitions in the current Project using Live Dashboard tools and registered Analytics providers. Discover and validate current data bindings before saving. Read the current draft revision and handle conflicts without overwriting another editor. Query with the current actor permissions; never copy credentials or query rows into the shared definition. Publishing a definition is separate from saving and refreshing data.' })
  }
}
