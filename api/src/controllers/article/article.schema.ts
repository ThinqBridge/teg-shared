import { z } from 'zod'

import { auditUserSchema, timestampSchema } from '../../utils/schema'

export const articleIdSchema = z.object({ id: z.uuid() })

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((value) => value || null)

export const updateArticleSchema = articleIdSchema.extend({
  author: optionalText(1000),
  contentText: optionalText(5_000_000),
  description: optionalText(10000),
  imageUrl: z
    .union([z.url({ protocol: /^https?$/ }).max(2048), z.literal(''), z.null()])
    .transform((value) => value || null),
  language: optionalText(100),
  siteName: optionalText(1000),
  title: z.string().trim().min(1, 'Enter a title.').max(1000)
})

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
  imageUrl: z.string().nullable(),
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
  contentText: z.string().nullable(),
  createdBy: auditUserSchema,
  createdById: z.string().nullable(),
  extractedAt: timestampSchema.nullable(),
  updatedBy: auditUserSchema,
  updatedById: z.string().nullable()
})
