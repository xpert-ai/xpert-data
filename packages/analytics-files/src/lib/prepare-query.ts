import { z } from 'zod/v3'
import type { AnalyticsBinding, AnalyticsSourceRef, JSONValue } from '@xpert-ai/contracts'
import { analyticsBindingSchema } from '@xpert-ai/plugin-sdk/analytics'
import { key, payloadSchema, PROVIDER, type Column, type FileDataset } from './schema'
import { FileQueryError, outputColumns } from './query'

// This optional discovery operation never reads rows. The returned Binding still goes
// through the normal authorized preview, execution limits and output validation.
export const preparation: JSONValue = {
  version: 1,
  tool: 'dashboard_prepare_query',
  intent: 'Use id for the new Binding. dimensions are source column keys. measures are {id,operation:count|sum|min|max,column?}. Each optional equality filter {column} adds that dimension to the output and aggregate grain for real dropdown choices. Without measures, return projected detail rows. Use custom Bindings for other predicates.',
  example: { id: 'sales', dimensions: ['channel'], measures: [{ id: 'orders', operation: 'count' }, { id: 'amount_sum', operation: 'sum', column: 'amount' }], filters: [{ column: 'region' }] }
}

const intentSchema = z.object({
  id: key,
  dimensions: z.array(key).max(80).default([]),
  measures: z.array(z.object({ id: key, operation: z.enum(['count', 'sum', 'min', 'max']), column: key.optional() }).strict()).max(20).default([]),
  filters: z.array(z.object({ column: key, operator: z.literal('eq').optional(), optional: z.literal(true).optional() }).strict()).max(12).default([])
}).strict()

const typeOfControl = {
  string: 'string', boolean: 'boolean', int64: 'string', decimal: 'string',
  float64: 'number', date: 'date', timestamp: 'string'
} as const satisfies Record<Column['logicalType'], AnalyticsBinding['parameters'][number]['type']>

export function prepareQuery(definition: FileDataset, source: AnalyticsSourceRef, contractHash: string, intent: unknown): JSONValue {
  const parsed = intentSchema.safeParse(intent)
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 8)
    return { status: issues.every(issue => issue.code === 'invalid_type' && issue.received === 'undefined') ? 'needs_input' : 'invalid',
      diagnostics: issues.map(issue => ({ field: issue.path.join('.'), code: issue.code })) }
  }
  const { id, dimensions, measures, filters } = parsed.data
  const controls = filters.map(filter => filter.column)
  if (new Set(controls).size !== controls.length || new Set(dimensions).size !== dimensions.length)
    return { status: 'invalid', diagnostics: ['Duplicate filter or dimension'] }
  if (!measures.length && !dimensions.length && !filters.length)
    return { status: 'needs_input', diagnostics: ['Specify at least one dimension or measure'] }
  const parameters: AnalyticsBinding['parameters'] = []
  for (const name of controls) {
    const column = definition.columns.find(c => c.key === name)
    if (!column) return { status: 'invalid', diagnostics: ['Unknown filter column: ' + name] }
    if (column.role !== 'dimension') return { status: 'unsupported', reason: 'Use a custom Binding for non-dimension selectors' }
    parameters.push({ name, controlId: name, type: typeOfControl[column.logicalType], required: false, defaultValue: null })
  }
  const missing = measures.filter(m => m.operation !== 'count' && !m.column)
  if (missing.length) return { status: 'needs_input', diagnostics: missing.map(m => m.id + ' requires a source column') }
  const keys = [...new Set([...dimensions, ...controls])]
  const payload = payloadSchema.safeParse({
    datasetId: definition.id, revision: definition.revision, contractHash,
    select: [...keys, ...measures.map(m => m.id)], groupBy: measures.length ? keys : [],
    filters: controls.map(column => ({ column, operator: 'eq', value: { type: 'parameter', name: column }, skipWhenNull: true })),
    aggregates: measures.map(({ id: key, ...measure }) => ({ key, ...measure }))
  })
  if (!payload.success) return { status: 'invalid', diagnostics: ['File query exceeds the projection or grouping limits'] }
  let columns: Column[]
  try {
    columns = outputColumns(definition, payload.data)
  } catch (error) {
    if (error instanceof FileQueryError) return { status: 'invalid', diagnostics: [error.guidance] }
    if (error instanceof Error && /^FILE_DATASET_[A-Z_]+$/.test(error.message))
      return { status: 'invalid', diagnostics: [error.message] }
    throw error
  }
  const fields = columns.map(({ key, label, logicalType, nullable, role, unit }) =>
    ({ id: key, sourceField: key, label, logicalType, nullable, role, ...(unit !== undefined ? { unit } : {}) }))
  const binding = analyticsBindingSchema.parse({
    id, source, providerId: PROVIDER, operation: 'query', contractVersion: 1,
    payload: payload.data, parameters, output: { datasetId: id, fields, grain: payload.data.groupBy }
  })
  return { status: 'ready', binding: JSON.parse(JSON.stringify(binding)) }
}
