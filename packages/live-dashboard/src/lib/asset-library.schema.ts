import { z } from 'zod/v3'

// Only ordinary, relative Project files. Managed/hidden namespaces stay with their owners.
export const assetPathSchema = z.string().max(1024).refine(value => value === '' ||
  value.split('/').every(part => !!part && !part.startsWith('.') && !/[\\\u0000-\u001f\u007f]/.test(part)), 'ASSET_PATH_INVALID')
export const assetNameSchema = z.string().trim().min(1).max(180).refine(value => !value.startsWith('.') && !/[\/\\\u0000-\u001f\u007f]/.test(value), 'ASSET_NAME_INVALID')
export const assetFilesQuerySchema = z.object({ path: assetPathSchema.default(''), search: z.string().trim().max(200).default(''), page: z.number().int().positive().default(1) }).strict()
export const assetFileSchema = z.object({ path: assetPathSchema, name: z.string(), kind: z.enum(['file', 'directory']), size: z.number(), updatedAt: z.string() })
export const assetFilesPageSchema = z.object({ items: z.array(assetFileSchema), page: z.number(), hasMore: z.boolean() })
export const assetFolderInputSchema = z.object({ path: assetPathSchema.default(''), name: assetNameSchema }).strict()
export const assetFileInputSchema = z.object({ path: assetPathSchema.refine(Boolean) }).strict()
export const assetUploadInputSchema = z.object({ path: assetPathSchema.default('') }).strict()
export const assetLocationSchema = z.object({ parameters: z.object({
  assetPath: assetPathSchema.optional(), assetSection: z.enum(['assets', 'projects', 'shared']).optional(),
  assetLayout: z.enum(['grid', 'list']).optional(), assetSearch: z.string().max(200).optional()
}).passthrough().optional() }).passthrough().transform(query => ({
  path: query.parameters?.assetPath ?? '', section: query.parameters?.assetSection ?? 'assets',
  layout: query.parameters?.assetLayout ?? 'list', search: query.parameters?.assetSearch ?? ''
}))
export type AssetLocation = z.infer<typeof assetLocationSchema>
export type AssetFile = z.infer<typeof assetFileSchema>
