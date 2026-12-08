import { createHash } from 'node:crypto'
import type { XpertResolvedViewHostContext } from '@xpert-ai/contracts'
import { AnalyticsDefinitionAuthoringCapability, type RuntimeCapabilityRegistry } from '@xpert-ai/plugin-sdk'
import type { DashboardManifest } from './dashboard.schema'

export type DataSharingPlan = { revision: string; definitions: Array<{
  definitionId: string; revision: string; name: string; bindingIds: string[]
}> }

export function definitionSharing(runtime: RuntimeCapabilityRegistry) {
  return runtime.get(AnalyticsDefinitionAuthoringCapability)?.sharing
}

export function sharingActor(context: XpertResolvedViewHostContext) {
  return { tenantId: context.tenantId!, organizationId: context.organizationId!, userId: context.userId! }
}

/** Derive consent from published bindings, never from client-supplied definition IDs. */
export async function dataSharingPlan(runtime: RuntimeCapabilityRegistry, context: XpertResolvedViewHostContext,
  artifactId: string, versionId: string, manifest: DashboardManifest): Promise<DataSharingPlan | null> {
  const capability = definitionSharing(runtime)
  const references = manifest.bindings.flatMap(binding => binding.source.kind === 'definition'
    ? [{ definitionId: binding.source.definitionId, versionId: binding.source.versionId, providerId: binding.providerId }] : [])
  if (!capability || !references.length) return null
  const states = await capability.inspect(sharingActor(context), references)
  const definitions = states.filter(item => item.visibility === 'private' && item.canShare).map(item => ({
    definitionId: item.definitionId, revision: item.revision, name: item.name,
    bindingIds: manifest.bindings.filter(binding => binding.source.kind === 'definition' && binding.source.definitionId === item.definitionId)
      .map(binding => binding.id).sort()
  })).sort((a, b) => a.definitionId.localeCompare(b.definitionId))
  if (!definitions.length) return null
  const revision = createHash('sha256').update(JSON.stringify([sharingActor(context), artifactId, versionId, definitions])).digest('hex')
  return { revision, definitions }
}

export function needsOtherPermission(issue: { code: string; bindingId?: string }, plan: DataSharingPlan | null): boolean {
  return issue.code !== 'ANALYTICS_DEFINITION_PRIVATE' || !plan?.definitions.some(item => item.bindingIds.includes(issue.bindingId ?? ''))
}
