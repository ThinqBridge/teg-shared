import { and, or } from '@prisma/orm-postgres/orm-client'
import { ApplicationFailure } from '@temporalio/common'
import { Temporal } from 'temporal-polyfill'
import { z } from 'zod'

import type { db } from '../prisma'

import { isCurrentSummary } from '../ai/summary.activity'

type Database = typeof db

const feedResultSchema = z.object({
  entries: z.array(z.object({ id: z.string(), link: z.string().nullable() }))
})
const articleResultSchema = z.object({
  author: z.string().nullable(),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/),
  contentText: z.string().trim().min(1).max(5_000_000),
  description: z.string().nullable(),
  imageUrl: z.string().nullable(),
  language: z.string().nullable(),
  publishedAt: z.iso.datetime({ offset: true }).nullable(),
  siteName: z.string().nullable(),
  title: z.string().trim().min(1)
})

export function createIngestionActivities(database: Database, serviceURL: string, request: typeof fetch = fetch) {
  async function readService(path: string, url: string) {
    const endpoint = serviceEndpoint(serviceURL, path, url)
    const response = await request(endpoint, { signal: AbortSignal.timeout(90_000) })
    if (!response.ok) {
      const body = z.object({ detail: z.string() }).safeParse(await response.json())
      const message = body.success ? body.data.detail : `Extraction service returned HTTP ${response.status}.`
      if ([413, 422].includes(response.status)) throw ApplicationFailure.nonRetryable(message, 'ExtractionRejected')
      throw new Error(message)
    }
    return response.json()
  }

  return {
    async discoverFeed(feedId: string): Promise<string[]> {
      const feed = await database.transaction(async (tx) => {
        await tx.orm.public.Feed.where({ id: feedId }).updateAll({ updatedAt: Temporal.Now.instant() })
        const current = await tx.orm.public.Feed.where((f) =>
          and(f.id.eq(feedId), f.active.eq(true), f.deletedAt.isNull())
        ).first()
        if (!current) return null
        await tx.orm.public.Feed.where({ id: feedId }).updateAll({
          attempts: current.attempts + 1,
          lastAttempt: Temporal.Now.instant(),
          updatedAt: Temporal.Now.instant()
        })
        return current
      })
      if (!feed) return []
      try {
        const result = feedResultSchema.parse(await readService('/feeds/parse', feed.rss))
        return await database.transaction(async (tx) => {
          // Updating the feed row serializes discovery and deletion for this feed.
          await tx.orm.public.Feed.where({ id: feedId }).updateAll({ updatedAt: Temporal.Now.instant() })
          const current = await tx.orm.public.Feed.where({ id: feedId }).first()
          if (!current || !current.active || current.deletedAt) return []
          if (current.rss !== feed.rss) throw new Error('Feed URL changed during discovery; retrying.')
          const ids = new Set<string>()
          for (const entry of result.entries) {
            if (!entry.link) continue
            let url: string
            try {
              url = normalizeLink(entry.link, feed.rss)
            } catch (error) {
              console.warn('Skipping invalid feed entry URL.', { entryId: entry.id, error, feedId })
              continue
            }
            const existing = await tx.orm.public.Link.where((l) =>
              or(l.url.eq(url), and(l.feedId.eq(feedId), l.sourceGuid.eq(entry.id)))
            )
              .orderBy((l) => l.createdAt.asc())
              .first()
            const link = existing
              ? existing
              : await tx.orm.public.Link.where({ url }).upsert({
                  create: { createdById: feed.createdById, feedId, sourceGuid: entry.id, url },
                  update: { lastSeenAt: Temporal.Now.instant() }
                })
            await tx.orm.public.Link.where({ id: link.id }).updateAll({ lastSeenAt: Temporal.Now.instant() })
            if (!link.active || link.deletedAt) continue
            if (link.status !== 'DONE' || !link.articleId) ids.add(link.id)
            else {
              const article = await tx.orm.public.Article.where({ id: link.articleId }).include('summary').first()
              if (article && !article.deletedAt && !isCurrentSummary(article.summary, article.contentHash))
                ids.add(link.id)
            }
          }
          await tx.orm.public.Feed.where({ id: feedId }).updateAll({
            lastError: null,
            lastSuccessAt: Temporal.Now.instant(),
            updatedAt: Temporal.Now.instant()
          })
          return [...ids]
        })
      } catch (error) {
        console.error('Feed discovery failed.', { error, feedId })
        await database.orm.public.Feed.where({ id: feedId }).updateAll({
          lastError: errorMessage(error),
          updatedAt: Temporal.Now.instant()
        })
        throw error
      }
    },

    async extractArticle(linkId: string): Promise<null | string> {
      const link = await database.transaction(async (tx) => {
        await tx.orm.public.Link.where({ id: linkId }).updateAll({ updatedAt: Temporal.Now.instant() })
        const current = await tx.orm.public.Link.where({ id: linkId }).first()
        if (!current || !current.active || current.deletedAt) return null
        if (current.articleId && current.status === 'DONE') return current
        if (current.feedId) {
          const feed = await tx.orm.public.Feed.where({ id: current.feedId }).first()
          if (!feed || !feed.active || feed.deletedAt) return null
        }
        await tx.orm.public.Link.where({ id: linkId }).updateAll({
          attempts: current.attempts + 1,
          lastAttempt: Temporal.Now.instant(),
          updatedAt: Temporal.Now.instant()
        })
        return current
      })
      if (!link) return null
      if (link.articleId && link.status === 'DONE') return link.articleId
      try {
        const result = articleResultSchema.parse(await readService('/articles/extract', link.url))
        return await database.transaction(async (tx) => {
          if (link.feedId) {
            await tx.orm.public.Feed.where({ id: link.feedId }).updateAll({ updatedAt: Temporal.Now.instant() })
            const feed = await tx.orm.public.Feed.where({ id: link.feedId }).first()
            if (!feed || !feed.active || feed.deletedAt) return null
          }
          // Lock the link before checking its article to make activity retries idempotent.
          await tx.orm.public.Link.where({ id: linkId }).updateAll({ updatedAt: Temporal.Now.instant() })
          const current = await tx.orm.public.Link.where({ id: linkId }).first()
          if (!current || !current.active || current.deletedAt) return null
          if (current.url !== link.url) throw new Error('Link URL changed during extraction; retrying.')
          if (current.articleId && current.status === 'DONE') return current.articleId
          const values = {
            ...result,
            extractedAt: Temporal.Now.instant(),
            publishedAt: result.publishedAt ? Temporal.Instant.from(result.publishedAt) : null
          }
          const article = current.articleId
            ? await tx.orm.public.Article.where({ id: current.articleId })
                .select('id')
                .upsert({
                  create: { ...values, createdById: current.createdById, id: current.articleId },
                  update: { ...values, updatedAt: Temporal.Now.instant(), updatedById: current.createdById }
                })
            : await tx.orm.public.Article.select('id').create({
                ...values,
                createdById: current.createdById
              })
          await tx.orm.public.Link.where({ id: linkId }).updateAll({
            articleId: article.id,
            lastError: null,
            nextAttemptAt: null,
            status: 'DONE',
            updatedAt: Temporal.Now.instant()
          })
          return article.id
        })
      } catch (error) {
        console.error('Article extraction failed.', { error, linkId })
        await database.orm.public.Link.where((l) => and(l.id.eq(linkId), l.status.neq('DONE'))).updateAll({
          lastError: errorMessage(error),
          status: 'FAILED',
          updatedAt: Temporal.Now.instant()
        })
        throw error
      }
    }
  }
}

export function normalizeLink(value: string, baseURL: string) {
  const url = new URL(value, baseURL)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
    throw new Error('Article links must use http(s) without credentials.')
  url.hash = ''
  return url.href
}

export function serviceEndpoint(serviceURL: string, path: string, url: string): URL {
  const endpoint = new URL(serviceURL)
  endpoint.pathname = `${endpoint.pathname.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`
  endpoint.search = ''
  endpoint.hash = ''
  endpoint.searchParams.set('url', url)
  return endpoint
}

function errorMessage(error: unknown) {
  return (error instanceof Error ? error.message : String(error)).slice(0, 2000)
}
