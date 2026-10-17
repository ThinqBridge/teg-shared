import { and } from '@prisma/orm-postgres/orm-client'
import { TRPCError } from '@trpc/server'

import { db } from '../../prisma'
import { adminProcedure, router } from '../../trpc'
import { articleDetailsSchema, articleIdSchema, articleListSchema, createIdeaSchema } from './article.schema'

export const articleRouter = router({
  create: adminProcedure.input(createIdeaSchema).mutation(async ({ ctx, input }) =>
    db.orm.public.Article.select('id').create({
      createdById: ctx.session.user.id,
      ideaText: input.ideaText,
      kind: 'IDEA',
      title: input.title
    })
  ),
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
        'ideaText',
        'kind',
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
  })
})
