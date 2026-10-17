import { and } from '@prisma/orm-postgres/orm-client'
import { TRPCError } from '@trpc/server'
import { Temporal } from 'temporal-polyfill'

import { db } from '../../prisma'
import { adminProcedure, router } from '../../trpc'
import { createFeedSchema, feedDetailsSchema, feedIdSchema, feedListSchema, updateFeedSchema } from './feed.schema'

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

export const feedRouter = router({
  create: adminProcedure.input(createFeedSchema).mutation(async ({ ctx, input }) =>
    db.transaction(async (tx) => {
      await requireUniqueRss(tx, input.rss)
      return tx.orm.public.Feed.select('id').create({
        createdById: ctx.session.user.id,
        name: input.name,
        rss: input.rss
      })
    })
  ),
  delete: adminProcedure.input(feedIdSchema).mutation(async ({ ctx, input }) => {
    await db.transaction(async (tx) => {
      await requireFeed(tx, input.id)
      const now = Temporal.Now.instant()
      await tx.orm.public.Feed.where({ id: input.id }).updateAll({
        deletedAt: now,
        deletedById: ctx.session.user.id,
        updatedAt: now,
        updatedById: ctx.session.user.id
      })
    })
    return { success: true }
  }),
  details: adminProcedure.input(feedIdSchema).query(async ({ input }) => {
    const feed = await db.orm.public.Feed.where((f) => and(f.id.eq(input.id), f.deletedAt.isNull()))
      .include('createdBy', (user) => user.select('id', 'name', 'email'))
      .include('updatedBy', (user) => user.select('id', 'name', 'email'))
      .include('deletedBy', (user) => user.select('id', 'name', 'email'))
      .first()
    if (!feed) throw new TRPCError({ code: 'NOT_FOUND', message: 'Feed not found.' })
    return feedDetailsSchema.parse(feed)
  }),
  list: adminProcedure.query(async () => {
    const feeds = await db.orm.public.Feed.where((f) => f.deletedAt.isNull())
      .select('id', 'name', 'rss', 'active', 'attempts', 'lastAttempt', 'createdAt', 'updatedAt')
      .orderBy([(f) => f.createdAt.desc(), (f) => f.id.asc()])
      .all()
    return feedListSchema.parse(feeds)
  }),
  update: adminProcedure.input(updateFeedSchema).mutation(async ({ ctx, input }) => {
    await db.transaction(async (tx) => {
      await requireFeed(tx, input.id)
      await requireUniqueRss(tx, input.rss, input.id)
      await tx.orm.public.Feed.where({ id: input.id }).updateAll({
        active: input.active,
        name: input.name,
        rss: input.rss,
        updatedAt: Temporal.Now.instant(),
        updatedById: ctx.session.user.id
      })
    })
    return { success: true }
  })
})

async function requireFeed(tx: Transaction, id: string) {
  const feed = await tx.orm.public.Feed.where((f) => and(f.id.eq(id), f.deletedAt.isNull()))
    .select('id')
    .first()
  if (!feed) throw new TRPCError({ code: 'NOT_FOUND', message: 'Feed not found.' })
}

async function requireUniqueRss(tx: Transaction, rss: string, excludeId?: string) {
  const existing = await tx.orm.public.Feed.where((f) =>
    excludeId ? and(f.rss.eq(rss), f.deletedAt.isNull(), f.id.neq(excludeId)) : and(f.rss.eq(rss), f.deletedAt.isNull())
  )
    .select('id')
    .first()
  if (existing) throw new TRPCError({ code: 'CONFLICT', message: 'This feed URL already exists.' })
}
