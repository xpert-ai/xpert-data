import { z } from 'zod/v3'

export const thumbnailInputSchema = z.object({ artifactId: z.string().uuid(), versionId: z.string().uuid().optional(),
  draftRevision: z.number().int().positive().optional() }).strict().refine(value =>
  (value.versionId !== undefined) !== (value.draftRevision !== undefined), 'Select one immutable version or draft revision')
export type ThumbnailInput = z.infer<typeof thumbnailInputSchema>
export const thumbnailResultSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('pending') }),
  z.object({ status: z.literal('unavailable') }),
  z.object({ status: z.literal('ready'), image: z.string().max(350000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/), capturedAt: z.string().datetime() })
])
export type ThumbnailResult = z.infer<typeof thumbnailResultSchema>
