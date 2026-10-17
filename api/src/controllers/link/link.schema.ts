import { z } from 'zod'

import { auditUserSchema, timestampSchema } from '../../utils/schema'

export const linkStatusSchema = z.enum(['PENDING', 'DONE', 'FAILED'])

export const linkIdSchema = z.object({ id: z.uuid() })

export const linkUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .pipe(z.url({ message: 'Enter a valid http(s) URL.', protocol: /^https?$/ }))

export const createLinkSchema = z.object({
  feedId: z.uuid().nullable().optional(),
  url: linkUrlSchema
})

export const updateLinkSchema = linkIdSchema.extend({
  active: z.boolean(),
  feedId: z.uuid().nullable(),
  status: linkStatusSchema,
  url: linkUrlSchema
})

const linkSchema = z.object({
  active: z.boolean(),
  article: z.object({ id: z.string(), title: z.string() }).nullable(),
  articleId: z.string().nullable(),
  attempts: z.number().int().nonnegative(),
  createdAt: timestampSchema,
  feed: z.object({ id: z.string(), name: z.string() }).nullable(),
  feedId: z.string().nullable(),
  id: z.string(),
  lastAttempt: timestampSchema.nullable(),
  lastError: z.string().nullable(),
  status: linkStatusSchema,
  updatedAt: timestampSchema,
  url: z.string()
})

export const linkListSchema = z.array(linkSchema)

export const linkDetailsSchema = linkSchema.extend({
  createdBy: auditUserSchema,
  createdById: z.string(),
  deletedAt: timestampSchema.nullable(),
  deletedBy: auditUserSchema,
  deletedById: z.string().nullable(),
  updatedBy: auditUserSchema,
  updatedById: z.string().nullable()
})
