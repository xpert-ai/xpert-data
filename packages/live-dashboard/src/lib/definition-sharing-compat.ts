import { AnalyticsDefinitionAuthoringCapability, type AnalyticsAuthoringScope, type RuntimeCapabilityRegistry } from '@xpert-ai/plugin-sdk'

/**
 * @deprecated Replace with the canonical AnalyticsDefinitionSharingApi when it is
 * available in the plugin's minimum published SDK. SDK 3.40–3.42 omit this optional
 * host extension; keep its consumed contract local instead of augmenting the SDK.
 */
interface DefinitionSharingCompat {
  inspect(actor: AnalyticsAuthoringScope['actor'], references: Array<{
    definitionId: string; versionId: string; providerId: string
  }>): Promise<Array<{
    definitionId: string; name: string; revision: string
    visibility: 'private' | 'organization'; canShare: boolean
  }>>
  authorizeOrganization(actor: AnalyticsAuthoringScope['actor'], input: {
    confirmed: true; definitions: Array<{ definitionId: string; revision: string }>
  }): Promise<void>
}

function supportsDefinitionSharing(value: unknown): value is DefinitionSharingCompat {
  return typeof value === 'object' && value !== null
    && 'inspect' in value && typeof value.inspect === 'function'
    && 'authorizeOrganization' in value && typeof value.authorizeOrganization === 'function'
}

/** Missing or incomplete host capabilities never authorize private definitions. */
export function definitionSharing(runtime: RuntimeCapabilityRegistry): DefinitionSharingCompat | undefined {
  const authoring = runtime.get(AnalyticsDefinitionAuthoringCapability)
  if (!authoring || !('sharing' in authoring)) return undefined
  return supportsDefinitionSharing(authoring.sharing) ? authoring.sharing : undefined
}
