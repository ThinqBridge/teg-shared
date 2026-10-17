import { and } from '@prisma/orm-postgres/orm-client'
import { TRPCError } from '@trpc/server'
import { Temporal } from 'temporal-polyfill'

import { db } from '../../prisma'
import { adminProcedure, router } from '../../trpc'
import { createLinkSchema, linkDetailsSchema, linkIdSchema, linkListSchema, updateLinkSchema } from './link.schema'

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

export const linkRouter = router({
  create: adminProcedure.input(createLinkSchema).mutation(async ({ ctx, input }) =>
    db.transaction(async (tx) => {
      if (input.feedId) await requireFeed(tx, input.feedId)
      const link = await tx.orm.public.Link.select('id').create({
        createdById: ctx.session.user.id,
        feedId: input.feedId ?? null,
        url: input.url
      })
      return { id: link.id }
    })
  ),
  delete: adminProcedure.input(linkIdSchema).mutation(async ({ ctx, input }) => {
    await db.transaction(async (tx) => {
      await requireLink(tx, input.id)
      const now = Temporal.Now.instant()
      await tx.orm.public.Link.where({ id: input.id }).updateAll({
        deletedAt: now,
        deletedById: ctx.session.user.id,
        updatedAt: now,
        updatedById: ctx.session.user.id
      })
    })
    return { success: true }
  }),
  details: adminProcedure.input(linkIdSchema).query(async ({ input }) => {
    const link = await db.orm.public.Link.where((l) => and(l.id.eq(input.id), l.deletedAt.isNull()))
      .include('feed', (feed) => feed.select('id', 'name'))
      .include('article', (article) => article.select('id', 'title'))
      .include('createdBy', (user) => user.select('id', 'name', 'email'))
      .include('updatedBy', (user) => user.select('id', 'name', 'email'))
      .include('deletedBy', (user) => user.select('id', 'name', 'email'))
      .first()
    if (!link) throw new TRPCError({ code: 'NOT_FOUND', message: 'Link not found.' })
    return linkDetailsSchema.parse(link)
  }),
  list: adminProcedure.query(async () => {
    const links = await db.orm.public.Link.where((l) => l.deletedAt.isNull())
      .select(
        'id',
        'feedId',
        'url',
        'status',
        'active',
        'attempts',
        'articleId',
        'lastAttempt',
        'lastError',
        'createdAt',
        'updatedAt'
      )
      .include('feed', (feed) => feed.select('id', 'name'))
      .include('article', (article) => article.select('id', 'title'))
      .orderBy([(l) => l.createdAt.desc(), (l) => l.id.asc()])
      .all()
    return linkListSchema.parse(links)
  }),
  update: adminProcedure.input(updateLinkSchema).mutation(async ({ ctx, input }) => {
    await db.transaction(async (tx) => {
      await requireLink(tx, input.id)
      if (input.feedId) await requireFeed(tx, input.feedId)
      await tx.orm.public.Link.where({ id: input.id }).updateAll({
        active: input.active,
        feedId: input.feedId,
        status: input.status,
        updatedAt: Temporal.Now.instant(),
        updatedById: ctx.session.user.id,
        url: input.url
      })
    })
    return { success: true }
  })
})

async function requireFeed(tx: Transaction, id: string) {
  const feed = await tx.orm.public.Feed.where((f) => and(f.id.eq(id), f.deletedAt.isNull()))
    .select('id')
    .first()
  if (!feed) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Select an existing feed.' })
}

async function requireLink(tx: Transaction, id: string) {
  const link = await tx.orm.public.Link.where((l) => and(l.id.eq(id), l.deletedAt.isNull()))
    .select('id')
    .first()
  if (!link) throw new TRPCError({ code: 'NOT_FOUND', message: 'Link not found.' })
}
