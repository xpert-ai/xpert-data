import * as React from 'react'
import { z } from 'zod/v3'
import type { JSONValue } from '@xpert-ai/contracts'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@xpert-ai/plugin-shadcn-ui'
import { sourceBindingSchema } from '../lib/data-source.schema'
import type { messages } from './i18n'

const tableMetadata = z.object({ object: z.object({ name: z.string(), schema: z.string().optional(), kind: z.enum(['table', 'view']) }),
  columns: z.array(z.object({ name: z.string(), dataType: z.string(), nullable: z.boolean().optional(), description: z.string().optional() })) })
const kindMetadata = z.object({ objectKind: z.enum(['table', 'view']) })
const fileColumns = z.object({ columns: z.array(z.object({ key: z.string(), description: z.string().optional() })) })

export function sourceItemMetadata(metadata?: JSONValue) {
  const table = tableMetadata.safeParse(metadata), canonical = sourceBindingSchema.safeParse(metadata)
  const descriptions = fileColumns.safeParse(metadata)
  const catalogKind = kindMetadata.safeParse(metadata)
  const fields = table.success ? table.data.columns : canonical.success ? canonical.data.binding.output.fields.map(field => ({
    name: field.sourceField, dataType: field.logicalType, nullable: field.nullable,
    description: descriptions.success ? descriptions.data.columns.find(column => column.key === field.sourceField)?.description : undefined
  })) : []
  return { fields, binding: canonical.success ? canonical.data.binding : undefined,
    kind: table.success ? table.data.object.kind : catalogKind.success ? catalogKind.data.objectKind : undefined }
}

export function SourceFields({ fields, t }: { fields: ReturnType<typeof sourceItemMetadata>['fields']; t: ReturnType<typeof messages> }) {
  return <div className="max-h-80 overflow-auto rounded-lg border"><Table aria-label={t.libFields}>
    <TableHeader><TableRow><TableHead>{t.libSourceField}</TableHead><TableHead>{t.libFieldType}</TableHead><TableHead>{t.sourceNullable}</TableHead><TableHead>{t.libDescription}</TableHead></TableRow></TableHeader>
    <TableBody>{fields.map(field => <TableRow key={field.name}><TableCell className="font-medium">{field.name}</TableCell><TableCell>{field.dataType}</TableCell><TableCell>{field.nullable === undefined ? '—' : field.nullable ? t.sourceYes : t.sourceNo}</TableCell><TableCell className="min-w-32 whitespace-normal">{field.description || '—'}</TableCell></TableRow>)}</TableBody>
  </Table></div>
}
