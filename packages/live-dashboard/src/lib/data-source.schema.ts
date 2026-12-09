import { z } from 'zod/v3'
import { analyticsOptionsSchema, analyticsSourceRefSchema, analyticsBindingSchema } from '@xpert-ai/plugin-sdk/analytics'

export const connectionSelectionSchema = z.object({ providerId: z.string().min(1).max(160), connectionKey: z.string().min(1).max(400) }).strict()
export const dataConnectionsSchema = z.array(connectionSelectionSchema.extend({ name: z.string() }))
export const databaseTypesSchema = z.array(z.object({ id: z.string().uuid(), name: z.string(), type: z.string().optional(), protocol: z.string().optional() }))
export const connectionInspectSchema = connectionSelectionSchema.extend({ input: analyticsOptionsSchema.default({}) }).strict()
export const connectionInspectionSchema = z.object({ inspectSchema: analyticsOptionsSchema, definitionSchema: analyticsOptionsSchema, instructions: z.string(), metadata: z.unknown() })
export const connectionRegisterSchema = connectionSelectionSchema.extend({ requestId: z.string().uuid(), name: z.string().trim().min(1).max(160), definition: analyticsOptionsSchema }).strict()
export const sourceReceiptSchema = z.object({ source: analyticsSourceRefSchema, providerId: z.string(), name: z.string() })
export const sourceUseSchema = z.object({ source: analyticsSourceRefSchema, providerId: z.string().min(1).max(160) }).strict()
export const sourceBindingSchema = z.object({ binding: analyticsBindingSchema })
export const dataUploadSchema = z.object({ requestId: z.string().uuid() }).strict()
export const fileSetupSchema = z.object({ path: z.string(), name: z.string(), definition: analyticsOptionsSchema,
  headers: z.array(z.string()), rows: z.array(z.array(z.union([z.string(), z.number(), z.boolean(), z.null()]))), totalRows: z.number() })
