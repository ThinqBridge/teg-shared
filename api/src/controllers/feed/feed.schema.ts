import { z } from 'zod'

import { auditUserSchema, timestampSchema } from '../../utils/schema'

export const feedIdSchema = z.object({ id: z.uuid() })

export const feedNameSchema = z.string().trim().min(1, 'Enter a feed name.').max(120)

export const feedRssSchema = z
  .string()
  .trim()
  .max(2048)
  .pipe(z.url({ message: 'Enter a valid http(s) feed URL.', protocol: /^https?$/ }))

export const createFeedSchema = z.object({ name: feedNameSchema, rss: feedRssSchema })

export const updateFeedSchema = feedIdSchema.extend({
  active: z.boolean(),
  name: feedNameSchema,
  rss: feedRssSchema
})

const feedSchema = z.object({
  active: z.boolean(),
  attempts: z.number().int(),
  createdAt: timestampSchema,
  id: z.string(),
  lastAttempt: timestampSchema.nullable(),
  lastError: z.string().nullable(),
  lastSuccessAt: timestampSchema.nullable(),
  linkCount: z.number().int().nonnegative(),
  name: z.string(),
  rss: z.string(),
  updatedAt: timestampSchema
})

export const feedListSchema = z.array(feedSchema)

export const feedDetailsSchema = feedSchema.extend({
  createdBy: auditUserSchema,
  createdById: z.string(),
  deletedAt: timestampSchema.nullable(),
  deletedBy: auditUserSchema,
  deletedById: z.string().nullable(),
  updatedBy: auditUserSchema,
  updatedById: z.string().nullable()
})
