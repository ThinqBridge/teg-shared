import { and } from '@prisma/orm-postgres/orm-client'
import { Client, Connection } from '@temporalio/client'
import { TRPCError } from '@trpc/server'
import { Temporal } from 'temporal-polyfill'

import { env } from '../../env'
import { startFeedExtraction } from '../../ingestion/dispatcher'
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
    const counts = await getLinkCounts([feed.id])
    return feedDetailsSchema.parse({ ...feed, linkCount: counts.get(feed.id) ?? 0 })
  }),
  extract: adminProcedure.input(feedIdSchema).mutation(async ({ input }) => {
    const feed = await db.orm.public.Feed.where((f) => and(f.id.eq(input.id), f.deletedAt.isNull()))
      .select('id', 'active')
      .first()
    if (!feed) throw new TRPCError({ code: 'NOT_FOUND', message: 'Feed not found.' })
    if (!feed.active) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Activate the feed before extracting it.' })
    let connection: Connection | undefined
    try {
      connection = await Connection.connect({ address: env.TEMPORAL_ADDRESS })
      const client = new Client({ connection, namespace: env.TEMPORAL_NAMESPACE })
      return await startFeedExtraction(client, feed.id, env.TEMPORAL_TASK_QUEUE)
    } catch (error) {
      console.error('Unable to start feed extraction.', { error, feedId: feed.id })
      throw new TRPCError({
        cause: error,
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Unable to start feed extraction. Please try again.'
      })
    } finally {
      await connection?.close()
    }
  }),
  list: adminProcedure.query(async () => {
    const feeds = await db.orm.public.Feed.where((f) => f.deletedAt.isNull())
      .select(
        'id',
        'name',
        'rss',
        'active',
        'attempts',
        'lastAttempt',
        'lastError',
        'lastSuccessAt',
        'createdAt',
        'updatedAt'
      )
      .orderBy([(f) => f.createdAt.desc(), (f) => f.id.asc()])
      .all()
    const counts = await getLinkCounts(feeds.map((feed) => feed.id))
    return feedListSchema.parse(feeds.map((feed) => ({ ...feed, linkCount: counts.get(feed.id) ?? 0 })))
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

async function getLinkCounts(feedIds: string[]) {
  if (!feedIds.length) return new Map<string, number>()
  const counts = await db.orm.public.Link.where((link) => and(link.feedId.in(feedIds), link.deletedAt.isNull()))
    .groupBy('feedId')
    .aggregate((aggregate) => ({ linkCount: aggregate.count() }))
  return new Map(counts.flatMap((count) => (count.feedId ? [[count.feedId, count.linkCount] as const] : [])))
}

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
