import { MAX_DASHBOARD_BINDINGS } from './capacity'
import { z } from 'zod/v3'
import { analyticsBindingSchema } from '@xpert-ai/plugin-sdk/analytics'
import { artifactDocumentHtml, artifactDocumentDependencyLocks } from '@xpert-ai/plugin-sdk/artifact-document'
import { sourceMetadataSchema, dashboardComponentsSchema } from './dashboard-sources'
import { templateOriginSchema } from './library/origin.schema'
import { exampleReferenceSchema } from './example-recipes'

const id = z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]{0,79}$/)
export const dashboardLayoutSchema = z.array(z.object({
  id, x: z.number().int().min(0).max(11), y: z.number().int().min(0).max(1999),
  w: z.number().int().min(2).max(12), h: z.number().int().min(3).max(40)
}).strict()).max(40).superRefine((items, ctx) => {
  for (const [index, item] of items.entries()) {
    const { id, x, y, w, h } = item
    const issue = (message: string) => ctx.addIssue({ code: 'custom', path: [index], message })
    if (x + w > 12 || y + h > 2000) issue(`Layout for ${id} exceeds the 12-column grid or row limit`)
    for (const other of items.slice(0, index)) {
      if (id === other.id) issue(`Duplicate layout item: ${id}`)
      else if (x < other.x + other.w && other.x < x + w && y < other.y + other.h && other.y < y + h)
        issue(`Overlapping layout items: ${id} and ${other.id}`)
    }
  }
})
export const dashboardSchema = z.object({
  schema: z.literal('xpert.live-dashboard'), id: z.string().uuid(), title: z.string().min(1).max(160),
  /** Recipe provenance is informational; successful execution must be checked independently. */
  example: exampleReferenceSchema.nullable().optional(),
  bindings: z.array(analyticsBindingSchema).max(MAX_DASHBOARD_BINDINGS),
  /** @beta Standard-renderer theme keys and their persisted meaning may change incompatibly during beta. */
  visualTheme: z.enum(['system', 'slate', 'contrast']).optional(),
  sourceMetadata: sourceMetadataSchema.optional(),
  /** @beta Fixed template provenance; informational only, never authorization or a live upgrade link. */
  templateOrigin: templateOriginSchema.optional(),
  components: dashboardComponentsSchema.optional(),
  presentation: z.object({ type: z.literal('html'), html: artifactDocumentHtml, dependencies: artifactDocumentDependencyLocks.optional() }).strict().optional(),
  controls: z.array(z.object({ controlId: id, type: z.enum(['string', 'number', 'boolean', 'date']),
    defaultValue: z.union([z.string(), z.number(), z.boolean(), z.null()]).optional(),
    allowedValues: z.array(z.union([z.string(), z.number(), z.boolean(), z.null()])).max(200).optional(),
    label: z.string().min(1).max(160) }).strict()).max(24),
  layout: dashboardLayoutSchema.optional(),
  charts: z.array(z.object({ id, title: z.string().min(1).max(160), type: z.enum(['bar', 'line', 'area', 'pie', 'scatter']),
    datasetId: id, x: id, y: id, color: id.optional() }).strict()).max(20),
  tables: z.array(z.object({ id, title: z.string().min(1).max(160), datasetId: id, fields: z.array(id).min(1).max(30) }).strict()).max(20)
}).strict().superRefine((manifest, ctx) => {
  const unique = (values: string[], name: string) => {
    if (new Set(values).size !== values.length) ctx.addIssue({ code: 'custom', message: `Duplicate ${name}` })
  }
  if (!manifest.bindings.length && (manifest.presentation || manifest.controls.length || manifest.charts.length || manifest.tables.length)) ctx.addIssue({ code: 'custom', message: 'An unconfigured draft must contain no views or controls' })
  unique(manifest.bindings.map((binding) => binding.id), 'binding')
  unique(manifest.bindings.map((binding) => binding.output.datasetId), 'dataset')
  unique((manifest.sourceMetadata ?? []).map(item => item.bindingId), 'source metadata')
  unique((manifest.components ?? []).map(item => item.id), 'component')
  unique((manifest.components ?? []).map(item => item.elementId), 'component element')
  for (const metadata of manifest.sourceMetadata ?? []) if (!manifest.bindings.some(binding => binding.id === metadata.bindingId))
    ctx.addIssue({ code: 'custom', message: 'Source metadata references an undeclared Binding' })
  for (const component of manifest.components ?? []) {
    unique(component.sources.map(source => source.bindingId), 'component source')
    for (const source of component.sources) {
      const binding = manifest.bindings.find(item => item.id === source.bindingId)
      if (!binding || source.fieldIds?.some(field => !binding.output.fields.some(item => item.id === field)))
        ctx.addIssue({ code: 'custom', message: 'Component references an undeclared Binding or field' })
    }
  }
  unique(manifest.controls.map((control) => control.controlId), 'control')
  const viewIds = [...manifest.charts, ...manifest.tables].map(view => view.id)
  unique(viewIds, 'view')
  if (manifest.layout) {
    if (manifest.presentation) ctx.addIssue({ code: 'custom', path: ['layout'], message: 'Layout is only supported for standard dashboards' })
    for (const [index, item] of manifest.layout.entries()) {
      if (!viewIds.includes(item.id)) ctx.addIssue({ code: 'custom', path: ['layout', index, 'id'], message: `Unknown layout view: ${item.id}` })
    }
    // Unplaced views are appended below the explicit grid, at most six rows per view.
    if (Math.max(0, ...manifest.layout.map(item => item.y + item.h)) + (viewIds.length - manifest.layout.length) * 6 > 2000)
      ctx.addIssue({ code: 'custom', path: ['layout'], message: 'Not enough rows for unplaced dashboard views' })
  }
  if (manifest.bindings.length && !manifest.presentation && !manifest.charts.length && !manifest.tables.length) ctx.addIssue({ code: 'custom', message: 'At least one chart or table is required' })
  if (manifest.presentation && (manifest.charts.length || manifest.tables.length)) ctx.addIssue({ code: 'custom', message: 'HTML presentation owns its charts; use empty charts/tables arrays' })
  for (const control of manifest.controls) {
    const parameters = manifest.bindings.flatMap((binding) => binding.parameters.filter((parameter) => parameter.controlId === control.controlId))
    if (!parameters.length) ctx.addIssue({ code: 'custom', message: 'Control is not bound to a query parameter' })
    const values = [...(control.defaultValue !== undefined ? [control.defaultValue] : []), ...(control.allowedValues ?? [])]
    if (values.some((value) => value !== null && (control.type === 'number' ? typeof value !== 'number' || !Number.isFinite(value) :
      control.type === 'boolean' ? typeof value !== 'boolean' : typeof value !== 'string')))
      ctx.addIssue({ code: 'custom', message: 'Control value has an incompatible type' })
    if (control.allowedValues && control.defaultValue !== undefined && !control.allowedValues.includes(control.defaultValue))
      ctx.addIssue({ code: 'custom', message: 'Default control value is not allowed' })
    for (const parameter of parameters) {
      if (parameter.defaultValue !== undefined && control.defaultValue !== undefined && parameter.defaultValue !== control.defaultValue)
        ctx.addIssue({ code: 'custom', message: 'Control and parameter defaults disagree' })
      // Match platform resolveAnalyticsParameters: null is governed by required, not the scalar allowlist.
      if (values.some((value) => value === null ? parameter.required : parameter.allowedValues && !parameter.allowedValues.includes(value)))
        ctx.addIssue({ code: 'custom', message: 'Control values conflict with parameter restrictions' })
    }
  }
  for (const binding of manifest.bindings) for (const parameter of binding.parameters) {
    const control = manifest.controls.find((control) => control.controlId === parameter.controlId)
    if (!control || control.type !== parameter.type) ctx.addIssue({ code: 'custom', message: 'Control mapping is missing or has an incompatible type' })
  }
  for (const view of [...manifest.charts, ...manifest.tables]) {
    const output = manifest.bindings.find((binding) => binding.output.datasetId === view.datasetId)?.output
    const fields = 'fields' in view ? view.fields : [view.x, view.y, ...(view.color ? [view.color] : [])]
    if (!output || fields.some((id) => !output.fields.some((field) => field.id === id))) ctx.addIssue({ code: 'custom', message: 'View references an undeclared Dataset field' })
    if ('y' in view && !output?.fields.some((field) => field.id === view.y && ['float64', 'int64', 'decimal'].includes(field.logicalType)))
      ctx.addIssue({ code: 'custom', message: 'Chart measure must be numeric' })
    if ('y' in view && view.type !== 'scatter' && output?.grain.some((id) => id !== view.x && id !== view.color))
      ctx.addIssue({ code: 'custom', message: 'Chart must encode every Dataset grain dimension in x/color; use another aggregated binding for totals' })
  }
})
/** Plugin-owned, versioned presentation definition. Bindings use the platform protocol unchanged;
 * native query payloads stay opaque here and belong to their provider. Saved versions contain no rows.
 */
export type DashboardManifest = z.output<typeof dashboardSchema>
/** Compare parsed, persisted JSON. Any new manifest field participates by default.
 * An unchanged resubmission still runs the normal save checks. */
export function isLayoutOnlyChange(before: DashboardManifest, after: DashboardManifest) {
  if (before.presentation || after.presentation) return false
  const { layout: oldLayout, ...oldDefinition } = before
  const { layout: newLayout, ...newDefinition } = after
  return JSON.stringify(oldLayout) !== JSON.stringify(newLayout) &&
    JSON.stringify(oldDefinition) === JSON.stringify(newDefinition)
}

/** Updates never choose identity or source scope; those come from the authorized saved version. */
export const dashboardChangesSchema = dashboardSchema.innerType().pick({ title: true, example: true, visualTheme: true, bindings: true,
  controls: true, charts: true, tables: true, layout: true, presentation: true, sourceMetadata: true, components: true }).partial().strict()
export type DashboardChanges = z.output<typeof dashboardChangesSchema>
export const controlsSchema = z.record(z.union([z.string().max(4000), z.number().finite(), z.boolean(), z.null()]))
export const saveSchema = z.object({ manifest: dashboardSchema, expectedVersionId: z.string().uuid().nullable(), expectedRevision: z.number().int().nonnegative().default(0) }).strict()
export const querySchema = z.object({ artifactId: z.string().uuid(), versionId: z.string().uuid().optional(), draftRevision: z.number().int().positive().optional(), controls: controlsSchema.default({}) }).strict()
/** Generated pages select a saved Binding by ID. Query text, provider and source overrides are rejected. */
export const queryBindingSchema = querySchema.extend({ bindingId: id,
  cache: z.object({ maxAgeMs: z.number().int().min(0).max(60000), forceRefresh: z.boolean().optional() }).strict().optional() }).strict()
