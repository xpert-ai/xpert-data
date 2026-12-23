import { z } from 'zod/v3'
import type { AnalyticsBinding, AnalyticsDiscoveryResult, AnalyticsSourceRef, JSONValue } from '@xpert-ai/contracts'
import { analyticsBindingObjectSchema, analyticsBindingSchema, analyticsDiscoveryResultSchema } from '@xpert-ai/plugin-sdk/analytics'
import { dataXpertQueryContract } from './discovery'
import { dataXpertPayloadSchema } from './payload'
import { createDataXpertOutput, createDataXpertOutputId, type dataXpertResultColumnSchema } from './result-schema'

const action = 'sql.query_cube_slice'
const ref = z.string().min(1).max(256)
const resource = z.string().min(1).max(160)
const target = z.object({ entityTypeCode: z.literal('semantic_cube'), entityRef: ref }).strict()
const arrayInput = z.object({ type: z.literal('array') })
const actionMetadata = z.object({
  actionTypeCode: z.literal(action), resourceId: resource, target,
  inputSchema: z.object({ properties: z.object({
    dimensions: arrayInput, measures: arrayInput, filters: arrayInput, limit: z.object({ type: z.literal('integer') })
  }) })
})
const contract = z.object({
  cubeId: z.string().min(1),
  dimensions: z.array(z.object({ name: ref, dimensionId: ref.optional(), label: z.string().nullish() })),
  measures: z.array(z.object({ name: ref, metricId: ref.optional(), type: z.string().nullish(), label: z.string().nullish() })),
  filterableFields: z.array(z.string()).default([])
})
const cubeMetadata = z.object({
  target, definition: z.object({
    adapterId: z.literal('semantic_model'), contractVersion: z.literal(1),
    metadata: z.object({ analysisContract: contract })
  })
})

type Item = AnalyticsDiscoveryResult['items'][number]
function supports(item: Item, resourceId: string, entityRef: string) {
  const meta = actionMetadata.safeParse(item.metadata)
  return item.kind === 'dataset' && item.id === action && meta.success &&
    meta.data.resourceId === resourceId && meta.data.target.entityRef === entityRef
}

function capability(resourceId: string, entityRef: string) {
  return {
    version: 1, tool: 'dashboard_prepare_query', datasetId: entityRef, context: { resourceId },
    intent: 'Use this datasetId (cube reference), not the Action code. Supply a new string id and arrays of exact dimension and measure names from this cube. Each optional dropdown {column} must be a filterable dimension. Omit target, parameterPaths, types and output. Only sum additive measures across groups. Use a separate exact-grain query for distinct counts or ratios.',
    example: { id: 'summary', dimensions: ['Category'], measures: ['Sales'], filters: [{ column: 'Region' }] }
  }
}

type Discover = (request: JSONValue) => Promise<AnalyticsDiscoveryResult>
const resourceMeta = z.object({ adapterId: z.literal('semantic_model'), entityTypes: z.array(z.string()) })

// A single unambiguous catalog path can be followed in two metadata reads. Do not
// guess among resources, cubes, pages or targets. The original browse path stays intact.
export async function describeSingleCube(page: AnalyticsDiscoveryResult, discover: Discover) {
  if (page.nextRequest || page.items.length !== 1) return page
  const [item] = page.items
  const resourceInfo = resourceMeta.safeParse(item.metadata)
  if (item.kind !== 'collection' || !resourceInfo.success || !resourceInfo.data.entityTypes.includes('semantic_cube') ||
      !resource.safeParse(item.id).success) return page
  const resourceId = item.id
  const cubes = await discover({ kind: 'entities', resourceId, entityTypeCode: 'semantic_cube' })
  if (cubes.nextRequest || cubes.items.length !== 1) return page
  const [entity] = cubes.items
  const info = cubeMetadata.safeParse(entity.metadata)
  if (entity.kind !== 'dataset' || !info.success || info.data.target.entityRef !== entity.id) return page
  const model = info.data.definition.metadata.analysisContract
  if (model.cubeId !== entity.id || !model.measures.length) return page
  const actions = await discover({ kind: 'actions', resourceId, target: info.data.target })
  if (actions.items.filter(i => supports(i, resourceId, entity.id)).length !== 1) return page
  const meta = item.metadata
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return page
  const fields = {
    cube: entity.name,
    dimensions: model.dimensions.map(d => ({ name: d.name, label: d.label ?? d.name })),
    measures: model.measures.map(m => ({ name: m.name, label: m.label ?? m.name, type: m.type ?? null })),
    filterableFields: model.filterableFields
  }
  const infoPage = analyticsDiscoveryResultSchema.safeParse({ ...page, items: [{ ...item, metadata: {
    ...meta, queryPreparation: { ...capability(resourceId, entity.id), actionTypeCode: action, ...fields }
  } }] })
  return infoPage.success ? infoPage.data : page
}

// Action IDs are shared by every cube. Keep the original Action item and bind preparation
// to its exact canonical target. Discovery context is a routing hint, never authorization.
export function advertiseCube(page: AnalyticsDiscoveryResult, resourceId: string, entityRef: string): AnalyticsDiscoveryResult {
  for (const item of page.items) {
    const meta = item.metadata
    if (!supports(item, resourceId, entityRef) || !meta || typeof meta !== 'object' || Array.isArray(meta)) continue
    meta.queryPreparation = capability(resourceId, entityRef)
  }
  return analyticsDiscoveryResultSchema.parse(page)
}

const envelope = z.object({
  datasetId: ref,
  prepareQuery: z.object({ version: z.literal(1), context: z.object({ resourceId: resource }).strict(), intent: z.unknown() }).strict()
}).strict()
const intentSchema = z.object({
  id: analyticsBindingObjectSchema.shape.id,
  dimensions: z.array(ref).max(20).default([]),
  measures: z.array(ref).min(1).max(60),
  filters: z.array(z.object({ column: ref, operator: z.literal('eq').optional(), optional: z.literal(true).optional() }).strict()).max(12).default([])
}).strict()
const controlTypes = {
  string: 'string', boolean: 'boolean', int64: 'string', decimal: 'string', float64: 'number', date: 'date', timestamp: 'string'
} as const
type Query = (id: string, payload: z.output<typeof dataXpertPayloadSchema>, values: Record<string, null>) =>
  Promise<{ effect: { columns: z.output<typeof dataXpertResultColumnSchema>[], rows: unknown[],
    summary: { truncated: boolean, rowCount: number, returnedRowCount: number } } }>

function resolve<T extends { name: string }>(entries: T[], key: string, alias: (entry: T) => string | undefined) {
  const matches = entries.filter(entry => entry.name === key || alias(entry) === key)
  return matches.length === 1 ? matches[0] : undefined
}

// Stable legal IDs keep the real SQL keys in sourceField, even for localized names.
function fieldId(name: string) {
  return analyticsBindingObjectSchema.shape.id.safeParse(name).success && !Object.hasOwn(Object.prototype, name)
    ? name : createDataXpertOutputId(name)
}

export async function prepareCube(
  request: JSONValue, source: AnalyticsSourceRef, maxRows: number,
  discover: Discover, query: Query
): Promise<AnalyticsDiscoveryResult> {
  const { datasetId, prepareQuery } = envelope.parse(request)
  const { resourceId } = prepareQuery.context
  const reply = (result: JSONValue) => analyticsDiscoveryResultSchema.parse({
    items: [{ id: datasetId, name: datasetId, kind: 'dataset', metadata: { queryPreparation: { version: 1, result } } }],
    queryContract: dataXpertQueryContract
  })
  const unsupported = (reason: string) => reply({ status: 'unsupported', reason })
  const invalid = (message: string) => reply({ status: 'invalid', diagnostics: [message] })
  const parsed = intentSchema.safeParse(prepareQuery.intent)
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 8)
    return reply({ status: issues.every(i => (i.code === 'invalid_type' && i.received === 'undefined') || i.code === 'too_small')
      ? 'needs_input' : 'invalid', diagnostics: issues.map(i => ({ field: i.path.join('.'), code: i.code })) })
  }
  const { id, dimensions, measures, filters } = parsed.data
  const cube = { entityTypeCode: 'semantic_cube', entityRef: datasetId }
  const entities = await discover({ kind: 'entities', resourceId, entityTypeCode: cube.entityTypeCode, query: datasetId })
  const matches = entities.items.filter(item => item.kind === 'dataset' && item.id === datasetId)
  const info = cubeMetadata.safeParse(matches.length === 1 ? matches[0].metadata : null)
  if (!info.success || info.data.target.entityRef !== datasetId ||
      info.data.definition.metadata.analysisContract.cubeId !== datasetId)
    return unsupported('Discover an exact semantic_model v1 cube with published dimensions and measures.')
  const model = info.data.definition.metadata.analysisContract
  const dimension = (key: string) => resolve(model.dimensions, key, d => d.dimensionId)
  const metric = (key: string) => resolve(model.measures, key, m => m.metricId)
  const groups = dimensions.map(dimension)
  const metrics = measures.map(metric)
  const selectors = filters.map(f => dimension(f.column))
  if (groups.some(d => !d) || metrics.some(m => !m) || selectors.some(d => !d))
    return invalid('Unknown or ambiguous selector. Copy dimensions[].name and measures[].name from this cube.')
  const names = groups.map(d => d!.name)
  const selected = metrics.map(m => m!.name)
  const controls = selectors.map(d => d!.name)
  if (selectors.some(d => !model.filterableFields.includes(d!.name) && !model.filterableFields.includes(d!.dimensionId ?? '')))
    return invalid('Use only published filterableFields for dropdowns.')
  if (new Set(controls).size !== controls.length || new Set(names).size !== names.length)
    return invalid('Repeated dimension or filter.')
  const grain = [...new Set([...names, ...controls])]
  const projection = [...grain, ...selected]
  if (grain.length > 20 || new Set(projection.map(fieldId)).size !== projection.length)
    return invalid('Duplicate output keys or too many dimensions.')
  if (grain.length !== names.length && metrics.some(m => m!.type !== 'sum'))
    return unsupported('Adding a selector would change the grain of a non-sum measure. Query it at its exact grain or use a custom Binding with separate options.')
  const actions = await discover({ kind: 'actions', resourceId, target: cube })
  if (actions.items.filter(item => supports(item, resourceId, datasetId)).length !== 1)
    return unsupported('This cube has no compatible authorized SQL slice Action.')
  const limit = Math.min(maxRows, 100)
  const payload = dataXpertPayloadSchema.parse({
    resourceId, actionTypeCode: action, target: cube,
    params: { dimensions: grain, measures: selected, filters: controls.map(field => ({ field, op: 'eq', value: null })), limit },
    parameterPaths: Object.fromEntries(controls.map((name, i) => [fieldId(name), ['filters', String(i), 'value']]))
  })
  const { effect } = await query(id, payload, Object.fromEntries(controls.map(name => [fieldId(name), null])))
  // SQL caps native slices at 100 even when a transport reports the page as complete.
  if (effect.summary.truncated || effect.rows.length >= limit || effect.summary.rowCount !== effect.rows.length ||
      effect.summary.returnedRowCount !== effect.rows.length)
    return reply({ status: 'needs_input', diagnostics: ['Slice may be incomplete. Reduce grouping cardinality or narrow the query with a custom Binding.'] })
  let output: AnalyticsBinding['output']
  try {
    output = createDataXpertOutput(id, effect.columns)
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('DATAX_RESULT_SCHEMA_'))
      return unsupported('Missing or ambiguous SQL column declarations. Inspect the native result before authoring.')
    throw error
  }
  const used = new Set<string>()
  for (const field of output.fields) {
    const hits = projection.filter(key => key === field.sourceField || key === field.semanticRef)
    const key = hits[0]
    if (hits.length !== 1 || used.has(key) || field.role !== (grain.includes(key) ? 'dimension' : 'measure'))
      return unsupported('Cannot map every declared SQL field to exactly one published selector and role.')
    used.add(key)
    field.id = fieldId(key)
    const label = (grain.includes(key) ? dimension(key) : metric(key))?.label
    if (label && label.length <= 160) field.label = label
  }
  if (used.size !== projection.length) return unsupported('The SQL result omitted a requested selector.')
  output.grain = grain.map(fieldId)
  const parameters = controls.map(name => {
    const controlId = fieldId(name)
    const field = output.fields.find(f => f.id === controlId)!
    return { name: controlId, controlId, type: controlTypes[field.logicalType], required: false, defaultValue: null }
  })
  const binding = analyticsBindingSchema.parse({
    id, source, providerId: 'data-xpert.ontology', operation: 'action', contractVersion: 1, payload, parameters, output
  })
  return reply({ status: 'ready', binding: JSON.parse(JSON.stringify(binding)) })
}
