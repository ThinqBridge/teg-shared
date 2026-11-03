import { and } from '@prisma/orm-postgres/orm-client'
import { TRPCError } from '@trpc/server'
import { createHash } from 'node:crypto'
import { Temporal } from 'temporal-polyfill'

import { createArticleSummarizer } from '../../ai/summary'
import { createSummaryActivity } from '../../ai/summary.activity'
import { env } from '../../env'
import { db } from '../../prisma'
import { adminProcedure, router } from '../../trpc'
import { articleDetailsSchema, articleIdSchema, articleListSchema, updateArticleSchema } from './article.schema'

export const articleRouter = router({
  delete: adminProcedure.input(articleIdSchema).mutation(async ({ ctx, input }) => {
    await db.transaction(async (tx) => {
      const article = await tx.orm.public.Article.where((a) => and(a.id.eq(input.id), a.deletedAt.isNull()))
        .select('id')
        .first()
      if (!article) throw new TRPCError({ code: 'NOT_FOUND', message: 'Article not found.' })
      const now = Temporal.Now.instant()
      await tx.orm.public.Article.where({ id: input.id }).updateAll({
        deletedAt: now,
        deletedById: ctx.session.user.id,
        updatedAt: now,
        updatedById: ctx.session.user.id
      })
    })
    return { success: true }
  }),
  details: adminProcedure.input(articleIdSchema).query(async ({ input }) => {
    const article = await db.orm.public.Article.where((a) => and(a.id.eq(input.id), a.deletedAt.isNull()))
      .include('link', (link) => link.select('url'))
      .include('summary', (summary) =>
        summary.select('deletedAt', 'generatedAt', 'language', 'modelName', 'summary', 'tokenCount', 'version')
      )
      .include('createdBy', (user) => user.select('id', 'name', 'email'))
      .include('updatedBy', (user) => user.select('id', 'name', 'email'))
      .first()
    if (!article) throw new TRPCError({ code: 'NOT_FOUND', message: 'Article not found.' })
    const { summary, ...articleDetails } = article
    return articleDetailsSchema.parse({
      ...articleDetails,
      summary: summary && !summary.deletedAt ? summary : null
    })
  }),
  list: adminProcedure.query(async () => {
    const articles = await db.orm.public.Article.where((article) => article.deletedAt.isNull())
      .select(
        'author',
        'createdAt',
        'description',
        'id',
        'imageUrl',
        'language',
        'publishedAt',
        'siteName',
        'title',
        'updatedAt'
      )
      .include('link', (link) => link.select('url'))
      .include('summary', (summary) =>
        summary.select('deletedAt', 'generatedAt', 'language', 'modelName', 'summary', 'tokenCount', 'version')
      )
      .orderBy([(article) => article.createdAt.desc(), (article) => article.id.asc()])
      .all()
    return articleListSchema.parse(
      articles.map(({ summary, ...article }) => ({
        ...article,
        summary: summary && !summary.deletedAt ? summary : null
      }))
    )
  }),
  summarize: adminProcedure.input(articleIdSchema).mutation(async ({ input }) => {
    const id = await createSummaryActivity(db, createArticleSummarizer(env.MODEL_ACCESS_KEY))(input.id)
    if (!id) throw new TRPCError({ code: 'NOT_FOUND', message: 'Article not found.' })
    return { id }
  }),
  update: adminProcedure.input(updateArticleSchema).mutation(async ({ ctx, input }) => {
    await db.transaction(async (tx) => {
      const article = await tx.orm.public.Article.where((a) => and(a.id.eq(input.id), a.deletedAt.isNull()))
        .select('id', 'contentText', 'contentHash')
        .first()
      if (!article) throw new TRPCError({ code: 'NOT_FOUND', message: 'Article not found.' })
      const { id, ...values } = input
      await tx.orm.public.Article.where({ id }).updateAll({
        ...values,
        contentHash:
          values.contentText === article.contentText
            ? article.contentHash
            : values.contentText
              ? createHash('sha256').update(values.contentText).digest('hex')
              : null,
        updatedAt: Temporal.Now.instant(),
        updatedById: ctx.session.user.id
      })
    })
    return { success: true }
  })
})
