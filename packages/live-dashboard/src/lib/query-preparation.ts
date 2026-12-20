import { tool } from '@langchain/core/tools'
import type { AnalyticsBinding, AnalyticsDiscoveryRequest, AnalyticsDiscoveryResult } from '@xpert-ai/contracts'
import { analyticsBindingSchema, analyticsOptionsSchema, analyticsSourceKey } from '@xpert-ai/plugin-sdk/analytics'
import { z } from 'zod/v3'
import { discoverToolSchema } from './agent.schema'
import { copy } from './i18n'
import { parseJsonInput } from './json-input'

export const PREPARE_GUIDANCE = `For a new query, inspect dashboard_discover items[].metadata.queryPreparation. When advertised use dashboard_prepare_query first. It produces a real previewId, canonical bindingJson, controls and verified selector sources. Do not retype fields, parameters or repeat a verified preview. For semantic models stay on dashboard_discover, never switch to ontology MCP or mix another model's IDs. A collection may already include queryPreparation for its single authorized cube; only follow inspectRequest with dashboard_discover if it is absent. When sql.query_cube_slice advertises preparation, use queryPreparation.datasetId and the published dimensions and measures as string arrays. Each dropdown is {column} using an exact filterable dimension. Do not sum distinct counts, ratios or averages across groups. For file.table HTML with additive measures use ONE intent with the display dimensions, counts, sums and dropdown filters. The provider includes each filter column in the returned grain. Combine rows by display category and compute KPIs from all returned rows, ratios from sums and counts. Do not add an extra totals or options Binding for that case. On needs_input supply the missing intent. For unsupported queries, advanced predicates or existing custom Bindings retain dashboard_preview and dashboard_preview_binding.`

const inputSchema = discoverToolSchema.pick({ source: true, providerId: true }).extend({
  datasetId: z.string().min(1).max(512).describe('Copy metadata.queryPreparation.datasetId when present (the cube reference for SQL), otherwise item.id. Never use a new Binding id.'),
  intentJson: z.string().min(2).max(15000).describe('JSON object matching metadata.queryPreparation.intent. For sql.query_cube_slice use {"id":"summary","dimensions":["Category"],"measures":["Sales"],"filters":[{"column":"Region"}]}. For file.table use {"id":"sales","dimensions":["channel"],"measures":[{"id":"orders","operation":"count"},{"id":"amount_sum","operation":"sum","column":"amount"}],"filters":[{"column":"region"}]}. Replace examples with real keys.')
}).strict()
const advertisement = z.object({ queryPreparation: z.object({
  version: z.literal(1), tool: z.literal('dashboard_prepare_query'),
  datasetId: z.string().min(1).max(512).optional(), context: analyticsOptionsSchema.optional()
}) })
const diagnostics = z.array(z.union([z.string().max(500), z.object({ field: z.string().max(256), code: z.string().max(100) }).strict()])).max(20)
const response = z.object({ queryPreparation: z.object({ version: z.literal(1), result: z.discriminatedUnion('status', [
  z.object({ status: z.literal('ready'), binding: analyticsBindingSchema }).strict(),
  z.object({ status: z.literal('invalid'), diagnostics }).strict(),
  z.object({ status: z.literal('needs_input'), diagnostics }).strict(),
  z.object({ status: z.literal('unsupported'), reason: z.string().max(500) }).strict()
]) }) })

// The capability is optional and scoped to the exact source version discovered during this run.
// Only the Provider interprets intent. A prepared Binding has no authority to change source.
export function queryPreparation() {
  const supported = new Map<string, z.infer<typeof advertisement>['queryPreparation'] | null>()
  const key = (input: Pick<AnalyticsDiscoveryRequest, 'source' | 'providerId'>, id: string) =>
    JSON.stringify([analyticsSourceKey(input.source), input.providerId, id])
  return {
    observe(input: AnalyticsDiscoveryRequest, result: AnalyticsDiscoveryResult) {
      for (const item of result.items ?? []) {
        const parsed = advertisement.safeParse(item.metadata)
        if (!parsed.success || (item.kind !== 'dataset' && !parsed.data.queryPreparation.datasetId)) continue
        const capability = parsed.data.queryPreparation
        const scope = key(input, capability.datasetId ?? item.id)
        const previous = supported.get(scope)
        // Never overwrite one target with another when two native resources use the same dataset ID.
        supported.set(scope, previous === undefined || (previous && JSON.stringify(previous.context) === JSON.stringify(capability.context))
          ? capability : null)
      }
    },
    guidance(input: AnalyticsDiscoveryRequest, result: AnalyticsDiscoveryResult) {
      if (result.items?.length !== 1 || result.nextRequest) return {}
      const [item] = result.items
      const capability = advertisement.safeParse(item.metadata)
      if (!capability.success) return {}
      const datasetId = capability.data.queryPreparation.datasetId ?? item.id
      if (!supported.get(key(input, datasetId))) return {}
      return {
        next: 'Discovery complete for this target. Call dashboard_prepare_query with the arguments below plus intentJson using the published fields. Only intentJson is JSON text. Do not switch data tools.',
        prepareArguments: { source: input.source, providerId: input.providerId, datasetId }
      }
    },
    createTool(discover: (input: AnalyticsDiscoveryRequest) => Promise<AnalyticsDiscoveryResult>,
      preview: (binding: AnalyticsBinding) => Promise<string>) {
      return tool(async (input: z.infer<typeof inputSchema>) => {
        const { source, providerId, datasetId, intentJson } = input
        const capability = supported.get(key(input, datasetId))
        if (!capability) return JSON.stringify({ status: 'unsupported',
          reason: 'Discover this exact source version and dataset first. Without queryPreparation use dashboard_preview or dashboard_preview_binding.' })
        const intent = analyticsOptionsSchema.parse(parseJsonInput(intentJson, 'intentJson'))
        const result = await discover({ source, providerId, request: { datasetId, prepareQuery: { version: 1, intent, ...(capability.context ? { context: capability.context } : {}) } } })
        const item = result.items?.find(i => i.kind === 'dataset' && i.id === datasetId)
        const metadata = response.safeParse(item?.metadata)
        if (!metadata.success) throw new Error('DASHBOARD_PREPARATION_RESPONSE_INVALID')
        const prepared = metadata.data.queryPreparation.result
        if (prepared.status !== 'ready') return JSON.stringify(prepared)
        const { binding } = prepared
        if (binding.providerId !== providerId || analyticsSourceKey(binding.source) !== analyticsSourceKey(source) ||
            binding.operation !== result.queryContract.operation || binding.contractVersion !== result.queryContract.contractVersion)
          throw new Error('DASHBOARD_PREPARATION_BINDING_MISMATCH')
        return preview(binding)
      }, {
        name: 'dashboard_prepare_query', schema: inputSchema, verboseParsingErrors: true,
        description: 'Preferred for new queries when discovery advertises queryPreparation. Ask the Provider to derive the typed Binding, preview it, and test nullable dimension filters in one read-only call. Use returned previewId and controls at save. No HTML or custom Binding input.',
        metadata: { toolDisplay: { tool: 'dashboard_prepare_query', activity: { kind: 'data', action: 'query' } }, toolName: copy('tool.prepareQuery') }
      })
    }
  }
}

export function preparationReceipt(binding: AnalyticsBinding, checkedControls: string[], truncated: boolean) {
  const controls = binding.parameters.map(parameter => {
    const field = binding.output.fields.find(f => f.id === parameter.controlId && f.role === 'dimension')
    return { controlId: parameter.controlId, type: parameter.type, defaultValue: parameter.defaultValue ?? null,
      label: field?.label ?? parameter.controlId, ...(parameter.allowedValues ? { allowedValues: parameter.allowedValues } : {}) }
  })
  const decimals = binding.output.fields.filter(f => f.logicalType === 'decimal' && f.role === 'measure').map(f => f.id)
  const ready = !truncated && controls.every(control => checkedControls.includes(control.controlId))
  return {
    status: ready ? 'ready' : 'incomplete', readyForHtml: ready, bindingId: binding.id, controls, checkedControls,
    ...(ready ? { htmlSubscription: {
      code: `live.subscribe(${JSON.stringify(binding.id).replace(/</g, '\\u003c')}, dataset => renderRows(dataset.rows, dataset.completeness));`,
      usage: 'Copy this line before live.ready(). Define function renderRows(rows, completeness) for the KPI, chart and table. Never pass renderRows itself as the listener. The SDK sends a Dataset object.'
    } } : {}),
    ...(decimals.length ? { decimalMeasures: decimals, htmlAmounts:
      `Include "decimal" in libraries. For additive fields use DashboardDecimal.format(DashboardDecimal.sum(rows, ${JSON.stringify(decimals[0])}), 2) or DashboardDecimal.usd(total) for USD. Group whole rows and use the same field ID on each group. For arrays of decimal strings use DashboardDecimal.sum(values) with no field ID.` } : {}),
    optionsSources: checkedControls.map(controlId => ({ controlId, bindingId: binding.id, fieldId: controlId })),
    next: ready ? 'Use this previewId and controls directly. For a single Binding dimension dropdown, use only live.bindSelect on an empty select. It preserves choices on filter and refresh. Do not preview again.' :
      'Check completeness and verify missing selector sources before authoring. Use a separate options Binding if needed.'
  }
}
