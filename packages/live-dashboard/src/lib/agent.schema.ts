import { parameterColumnAliases } from './binding-parameters'
import { MAX_DASHBOARD_BINDINGS } from './capacity'
import { z } from 'zod/v3'
import type { AnalyticsDiscoveryResult } from '@xpert-ai/contracts'
import { analyticsSourceRefSchema, analyticsBindingObjectSchema, analyticsBindingSchema, analyticsOptionsSchema } from '@xpert-ai/plugin-sdk/analytics'
import { dashboardSchema } from './dashboard.schema'
import { jsonEncodedSchema, workspaceRelativeFilePathSchema } from '@xpert-ai/plugin-sdk'
import { libraryRequestsSchema } from './document-libraries'
import { parseJsonInput } from './json-input'

// LLM tool schemas cannot reliably express recursive JSON unions. Only this model boundary uses JSON text.
const objectJson = z.string().min(2).max(64000).describe('A JSON object encoded as text. Use the exact provider-owned contract from discovery. No Markdown fences.')
const agentControlsSchema = z.array(dashboardSchema.innerType().shape.controls.element.extend({
  defaultValue: dashboardSchema.innerType().shape.controls.element.shape.defaultValue.unwrap()
    .describe('Required: copy the verified Binding parameter defaultValue, including explicit null for an all-values filter.')
})).max(24)
export const discoverToolSchema = z.object({ source: jsonEncodedSchema(analyticsSourceRefSchema, { maxChars: 1024 }), providerId: z.string().min(1).max(160),
  requestJson: objectJson.default('{}').describe('JSON text. Start with "{}"; then JSON.stringify the returned inspectRequest/nextRequest directly. Do not wrap it in inspectRequest.') }).strict()
export const agentBindingSchema = analyticsBindingObjectSchema.omit({ payload: true, id: true, operation: true, contractVersion: true }).extend({
  parameters: z.array(analyticsBindingObjectSchema.shape.parameters.element.omit({ controlId: true })).max(24),
  payloadJson: objectJson
}).strict()
export const previewToolSchema = z.object({ binding: agentBindingSchema }).strict()
export const createToolSchema = dashboardSchema.innerType().omit({ schema: true, id: true, bindings: true, presentation: true, templateOrigin: true }).extend({
  creationIntent: z.enum(['new', 'copy']).optional().describe('Set "new" on the first save of an explicitly requested independent dashboard, even without an editing target. Use "copy" only for an explicit copy. Use dashboard_open/update for edits.'),
  title: dashboardSchema.innerType().shape.title.describe('Saved Artifact title. When renaming an HTML dashboard, include the new title in the SAME dashboard_update call as htmlPath; changing the HTML heading alone does not rename the saved Artifact.'),
  supersedesPaths: z.array(workspaceRelativeFilePathSchema).max(16).optional().describe('Explicitly abandon earlier unsaved HTML creation candidates after this dashboard saves successfully. Copy exact pending paths; never include an Artifact editing copy. Files are not deleted or claimed as saved. Also use when choosing a standard dashboard instead of an HTML prototype.'),
  controls: jsonEncodedSchema(agentControlsSchema),
  layout: jsonEncodedSchema(dashboardSchema.innerType().shape.layout.unwrap()).optional().describe(
    'Optional standard dashboard layout. Replace with non-overlapping {id,x,y,w,h} rectangles using chart/table IDs. Zero-based 12-column grid, x+w <= 12, w >= 2, h 3–40, y+h <= 2000. Unplaced views follow below. Omit to preserve on update, [] to reset.'),
  charts: jsonEncodedSchema(dashboardSchema.innerType().shape.charts),
  tables: jsonEncodedSchema(dashboardSchema.innerType().shape.tables),
  sourceMetadata: jsonEncodedSchema(dashboardSchema.innerType().shape.sourceMetadata.unwrap()).optional(),
  components: jsonEncodedSchema(dashboardSchema.innerType().shape.components.unwrap()).optional(),
  previewIds: jsonEncodedSchema(z.array(z.string().min(1)).min(1).max(MAX_DASHBOARD_BINDINGS)).describe('Copy each current-run previewId from dashboard_prepare_query (status ready), dashboard_preview, dashboard_preview_binding, or a successful dashboard_preview_batch item. Reuse a ready receipt directly with the same Binding and default controls. Preview again after changing either. On update, include every new or changed binding once by stable binding.id. Omitted bindings remain. Keep these receipts when retrying a failed save.')
}).strict()
export const htmlPathSchema = workspaceRelativeFilePathSchema.refine(path => {
  const name = path.split('/').at(-1) ?? ''
  return path.length <= 300 && /\.html$/i.test(name) && name.slice(0, -5).trim().length > 0 && !name.startsWith('.')
}, 'Use a named HTML file such as dashboards/sales.html; .html alone is not a dashboard filename.')
  .describe('Workspace-relative HTML file created or edited with SandboxFile, for example dashboards/sales.html. Copy the complete htmlPath from dashboard_open when editing.')
export const createHtmlToolSchema = createToolSchema.omit({ charts: true, tables: true, layout: true }).extend({ path: htmlPathSchema,
  libraries: libraryRequestsSchema.optional().describe('Bundled IDs from dashboard_libraries. Include decimal for DashboardDecimal exact totals, echarts or three for charts. Omit if no packaged libraries are used. Optional: add exactly one visual theme (trend-workspace, profit-atlas, customer-brief) with echarts. Preserve the saved theme unless a change is requested.') }).strict()
export function parseObjectJson(text: string, field: 'requestJson' | 'binding.payloadJson' = 'requestJson') {
  const parsed = analyticsOptionsSchema.safeParse(parseJsonInput(text, field))
  if (!parsed.success) throw new Error(`DASHBOARD_INVALID_JSON: ${field} is valid JSON but must be an object matching the returned provider contract; arrays, null and scalar values are not accepted.`)
  return parsed.data
}
export function fromAgentBinding(input: z.infer<typeof agentBindingSchema>, contract: AnalyticsDiscoveryResult['queryContract']) {
  const { payloadJson, ...binding } = input
  const payload = parseObjectJson(payloadJson, 'binding.payloadJson')
  const aliases = parameterColumnAliases(payload)
  return analyticsBindingSchema.parse({ ...binding, id: input.output.datasetId,
    operation: contract.operation, contractVersion: contract.contractVersion,
    // Provider parameter names remain stable in the payload. Use the source column as
    // the dashboard control when the provider query names a filter like hotel_filter.
    parameters: input.parameters.map(parameter => ({ ...parameter, controlId: aliases.get(parameter.name) || parameter.name })), payload })
}
