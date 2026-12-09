import type { AnalyticsBinding, AnalyticsField, AnalyticsSourceRef } from '@xpert-ai/contracts'
import type { DatabaseObjectDetail } from '@xpert-ai/plugin-sdk'

const quote = (identifier: string) => `"${identifier.replace(/"/g, '""')}"`

/** A reusable row query, derived only from inspected metadata. Preview limits belong to execution. */
export function postgresTableBinding(detail: DatabaseObjectDetail, source: AnalyticsSourceRef): AnalyticsBinding {
  const primary = new Set(detail.keys.filter(key => key.kind === 'primary').flatMap(key => key.columns))
  const fields: AnalyticsField[] = detail.columns.map((column, index) => {
    const type = column.dataType.toLowerCase().replace(/\(.*\)/, '').trim()
    const logicalType: AnalyticsField['logicalType'] = ['smallint', 'integer', 'real', 'double precision'].includes(type) ? 'float64'
      : type === 'bigint' ? 'int64' : ['numeric', 'decimal'].includes(type) ? 'decimal'
      : type === 'boolean' ? 'boolean' : type === 'date' ? 'date'
      : ['timestamp with time zone', 'timestamptz'].includes(type) ? 'timestamp' : 'string'
    return { id: `column_${index + 1}`, sourceField: column.name, label: column.name, logicalType,
      role: primary.has(column.name) ? 'identifier' : ['date', 'timestamp'].includes(logicalType) ? 'time' : 'dimension', nullable: column.nullable ?? true }
  })
  const columns = fields.map(field => `${field.logicalType === 'string' ? `CAST(${quote(field.sourceField)} AS text)` : quote(field.sourceField)} AS ${quote(field.sourceField)}`)
  const location = { schema: detail.object.schema ?? 'public', ...(detail.object.database ? { database: detail.object.database } : {}) }
  return { id: 'table_rows', source, providerId: 'postgres.sql', operation: 'query', contractVersion: 1,
    payload: { sql: `SELECT ${columns.join(', ')} FROM ${quote(location.schema)}.${quote(detail.object.name)}`, parameterOrder: [], location },
    parameters: [], output: { datasetId: 'table_rows', fields, grain: fields.filter(field => primary.has(field.sourceField)).map(field => field.id) } }
}
