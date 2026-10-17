import { z } from 'zod'

import { auditUserSchema, timestampSchema } from '../../utils/schema'

export const articleIdSchema = z.object({ id: z.uuid() })

export const createIdeaSchema = z.object({
  ideaText: z.string().trim().min(1, 'Enter your idea.').max(50000),
  title: z.string().trim().min(1, 'Enter a title.').max(300)
})

const articleKindSchema = z.enum(['IDEA', 'LINK'])

const articleSummarySchema = z.object({
  generatedAt: timestampSchema,
  language: z.string().nullable(),
  modelName: z.string(),
  summary: z.string(),
  tokenCount: z.number().int().nullable(),
  version: z.number().int()
})

const articleSchema = z.object({
  author: z.string().nullable(),
  createdAt: timestampSchema,
  description: z.string().nullable(),
  id: z.string(),
  ideaText: z.string().nullable(),
  imageUrl: z.string().nullable(),
  kind: articleKindSchema,
  language: z.string().nullable(),
  link: z.object({ url: z.string() }).nullable(),
  publishedAt: timestampSchema.nullable(),
  siteName: z.string().nullable(),
  summary: articleSummarySchema.nullable(),
  title: z.string(),
  updatedAt: timestampSchema
})

export const articleListSchema = z.array(articleSchema)

export const articleDetailsSchema = articleSchema.extend({
  contentHash: z.string().nullable(),
  createdBy: auditUserSchema,
  createdById: z.string().nullable(),
  extractedAt: timestampSchema.nullable(),
  updatedBy: auditUserSchema,
  updatedById: z.string().nullable()
})
