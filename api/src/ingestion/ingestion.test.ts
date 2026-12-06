import pgvector from '@prisma/orm-extension-pgvector/runtime'
import postgres from '@prisma/orm-postgres/runtime'
import { Client, Connection, WorkflowFailedError } from '@temporalio/client'
import { NativeConnection, Worker } from '@temporalio/worker'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { Pool } from 'pg'

import type { Contract } from '../prisma/generated/contract.d'
import type { feedIngestionWorkflow } from './workflows'

import { summaryModelName, summaryPromptVersion } from '../ai/summary'
import { createSummaryActivity } from '../ai/summary.activity'
import contractJson from '../prisma/generated/contract.json' with { type: 'json' }
import { createIngestionActivities, normalizeLink, serviceEndpoint } from './activities'
import { dispatchPendingFeeds, startFeedExtraction } from './dispatcher'

describe('feed ingestion', () => {
  it('preserves service URL prefixes for extraction endpoints', () => {
    for (const base of ['https://example.org/service', 'https://example.org/service/']) {
      const endpoint = serviceEndpoint(base, '/feeds/parse', 'https://feed.example/rss?a=1')
      assert.equal(endpoint.pathname, '/service/feeds/parse')
      assert.equal(endpoint.searchParams.get('url'), 'https://feed.example/rss?a=1')
    }
    assert.equal(
      serviceEndpoint('http://localhost:8000', '/articles/extract', 'https://example.org').pathname,
      '/articles/extract'
    )
  })

  it('normalizes relative URLs and removes fragments', () => {
    assert.equal(normalizeLink('/article#section', 'https://example.org/rss'), 'https://example.org/article')
    assert.equal(normalizeLink('https://EXAMPLE.org:443/article', 'https://example.org'), 'https://example.org/article')
  })

  it('rejects non-http URLs and embedded credentials', () => {
    for (const value of ['mailto:editor@example.org', 'javascript:alert(1)', 'http://user:password@example.org']) {
      assert.throws(() => normalizeLink(value, 'https://example.org/rss'))
    }
  })

  it(
    'dispatches persisted feeds through Temporal and saves articles idempotently through Prisma',
    { skip: process.env.RUN_INGESTION_INTEGRATION !== '1', timeout: 120_000 },
    async () => {
      const databaseURL = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL
      assert.ok(databaseURL, 'DATABASE_URL or TEST_DATABASE_URL is required.')
      const name = `ingestion_test_${randomUUID().replaceAll('-', '')}`
      const admin = new Pool({ connectionString: databaseURL })
      await admin.query(`CREATE DATABASE "${name}"`)
      const isolatedURL = new URL(databaseURL)
      isolatedURL.pathname = `/${name}`
      const database = postgres<Contract>({
        contractJson,
        extensions: [pgvector],
        url: isolatedURL.href
      })
      let feedRequests = 0
      let articleRequests = 0
      const service = createServer((req, res) => {
        const url = new URL(req.url ?? '/', 'http://localhost')
        res.setHeader('Content-Type', 'application/json')
        if (url.pathname === '/feeds/parse') {
          feedRequests++
          if (feedRequests === 1) {
            res.writeHead(503)
            res.end(JSON.stringify({ detail: 'Temporary feed outage' }))
            return
          }
          const failedFeed = url.searchParams.get('url')?.endsWith('/failed-feed')
          res.end(
            JSON.stringify({
              entries: failedFeed
                ? [
                    { id: 'broken', link: 'https://example.org/broken' },
                    { id: 'second', link: 'https://example.org/second' }
                  ]
                : [
                    { id: 'one', link: '/article#heading' },
                    { id: 'one', link: 'https://example.org/article' },
                    { id: 'two', link: 'https://example.org/article' },
                    { id: 'invalid', link: 'mailto:editor@example.org' },
                    { id: 'missing', link: null }
                  ]
            })
          )
        } else if (url.pathname === '/articles/extract') {
          articleRequests++
          if (url.searchParams.get('url')?.endsWith('/broken')) {
            res.writeHead(422)
            res.end(JSON.stringify({ detail: 'No extractable article' }))
            return
          }
          res.end(
            JSON.stringify({
              author: 'Test Author',
              contentHash: 'a'.repeat(64),
              contentText: 'Original article text written for the ingestion test.',
              description: 'Test article description.',
              imageUrl: null,
              language: 'en',
              publishedAt: '2026-10-17T12:00:00+00:00',
              siteName: 'Test Publication',
              title: 'Test article'
            })
          )
        } else {
          res.writeHead(404)
          res.end(JSON.stringify({ detail: 'Not found' }))
        }
      })
      let connection: NativeConnection | undefined
      let clientConnection: Connection | undefined
      try {
        execFileSync('npm', ['exec', '--no', '--', 'prisma', 'db', 'migrate'], {
          cwd: fileURLToPath(new URL('../..', import.meta.url)),
          env: { ...process.env, DATABASE_URL: isolatedURL.href },
          stdio: 'pipe'
        })
        service.listen(0, '127.0.0.1')
        await once(service, 'listening')
        const address = service.address()
        assert.ok(address && typeof address !== 'string')
        let summaryRequests = 0
        const summarizeArticle = createSummaryActivity(database, async (article) => {
          summaryRequests++
          if (summaryRequests === 1) throw new Error('Temporary model outage')
          return {
            language: article.language,
            modelName: summaryModelName,
            promptVersion: summaryPromptVersion,
            summary: `Summary of ${article.title}.`,
            tokenCount: 100
          }
        })
        const activities = {
          ...createIngestionActivities(database, `http://127.0.0.1:${address.port}`),
          summarizeArticle
        }
        const user = await database.orm.public.User.select('id').create({
          email: `${name}@example.invalid`,
          firstName: 'Test',
          lastName: 'User',
          name: 'Test User'
        })
        const feed = await database.orm.public.Feed.select('id').create({
          createdById: user.id,
          name: 'Test feed',
          rss: 'https://example.org/rss'
        })
        const taskQueue = `ingestion-test-${randomUUID()}`
        const temporalAddress = process.env.TEMPORAL_ADDRESS ?? 'localhost:7233'
        connection = await NativeConnection.connect({ address: temporalAddress })
        clientConnection = await Connection.connect({ address: temporalAddress })
        const client = new Client({
          connection: clientConnection,
          namespace: process.env.TEMPORAL_NAMESPACE ?? 'default'
        })
        const worker = await Worker.create({
          activities,
          connection,
          namespace: process.env.TEMPORAL_NAMESPACE ?? 'default',
          taskQueue,
          workflowsPath: fileURLToPath(new URL('./workflows.ts', import.meta.url))
        })
        await worker.runUntil(async () => {
          await dispatchPendingFeeds(database, client, taskQueue)
          await dispatchPendingFeeds(database, client, taskQueue)
          const result = await client.workflow
            .getHandle<typeof feedIngestionWorkflow>(`feed-ingestion-${feed.id}`)
            .result()
          assert.deepEqual(result, { discovered: 1, extracted: 1 })
          const links = await database.orm.public.Link.all()
          assert.equal(links.length, 1)
          assert.equal(links[0]?.status, 'DONE')
          assert.equal(links[0]?.attempts, 1)
          assert.equal(links[0]?.lastError, null)
          const savedFeed = await database.orm.public.Feed.where({ id: feed.id }).first()
          assert.equal(savedFeed?.attempts, 2)
          assert.equal(savedFeed?.lastError, null)
          assert.ok(savedFeed?.lastSuccessAt)
          const articles = await database.orm.public.Article.all()
          assert.equal(articles.length, 1)
          assert.equal(articles[0]?.createdById, user.id)
          assert.equal(articles[0]?.contentText, 'Original article text written for the ingestion test.')
          assert.ok(articles[0]?.extractedAt)
          const summary = await database.orm.public.Summary.where({ articleId: articles[0]!.id }).first()
          assert.equal(summary?.summary, 'Summary of Test article.')
          assert.equal(summary?.sourceContentHash, 'a'.repeat(64))
          assert.equal(summary?.modelName, summaryModelName)
          assert.equal(summary?.promptVersion, summaryPromptVersion)
          assert.equal(summary?.tokenCount, 100)
          assert.equal(summary?.createdById, user.id)
          assert.equal(summary?.version, 1)
          assert.equal(summaryRequests, 2)
          assert.equal(await activities.summarizeArticle(articles[0]!.id), summary?.id)
          assert.equal(summaryRequests, 2)
          assert.equal(await activities.extractArticle(links[0]!.id), articles[0]?.id)
          assert.equal(articleRequests, 1)
          const restarted = await startFeedExtraction(client, feed.id, taskQueue)
          assert.equal(restarted.alreadyRunning, false)
          assert.equal((await startFeedExtraction(client, feed.id, taskQueue)).alreadyRunning, true)
          const repeat = await client.workflow
            .getHandle<typeof feedIngestionWorkflow>(`feed-ingestion-${feed.id}`)
            .result()
          assert.deepEqual(repeat, { discovered: 0, extracted: 0 })
          assert.equal((await database.orm.public.Article.all()).length, 1)
          assert.equal(articleRequests, 1)

          await database.orm.public.Article.where({ id: articles[0]!.id }).updateAll({
            contentHash: 'b'.repeat(64),
            contentText: 'Updated article text.'
          })
          await Promise.all([
            activities.summarizeArticle(articles[0]!.id),
            activities.summarizeArticle(articles[0]!.id)
          ])
          const regenerated = await database.orm.public.Summary.where({ articleId: articles[0]!.id }).first()
          assert.equal(regenerated?.id, summary?.id)
          assert.equal(regenerated?.version, 2)
          assert.equal(regenerated?.sourceContentHash, 'b'.repeat(64))
          assert.equal((await database.orm.public.Summary.all()).length, 1)

          const concurrent = await database.orm.public.Link.select('id').create({
            createdById: user.id,
            url: 'https://example.org/concurrent'
          })
          const ids = await Promise.all([
            activities.extractArticle(concurrent.id),
            activities.extractArticle(concurrent.id)
          ])
          assert.equal(ids[0], ids[1])
          assert.equal((await database.orm.public.Article.all()).length, 2)
          const changedDuringGeneration = createSummaryActivity(database, async (article) => {
            await database.orm.public.Article.where({ id: ids[0]! }).updateAll({
              contentHash: 'c'.repeat(64),
              contentText: 'Text changed while generating.'
            })
            return {
              language: article.language,
              modelName: summaryModelName,
              promptVersion: summaryPromptVersion,
              summary: 'Stale summary.',
              tokenCount: null
            }
          })
          await assert.rejects(changedDuringGeneration(ids[0]!), /changed during summary generation/)
          assert.equal(await database.orm.public.Summary.where({ articleId: ids[0]! }).first(), null)

          const failedFeed = await database.orm.public.Feed.select('id').create({
            createdById: user.id,
            name: 'Partially failing feed',
            rss: 'https://example.org/failed-feed'
          })
          await dispatchPendingFeeds(database, client, taskQueue)
          await assert.rejects(
            client.workflow.getHandle(`feed-ingestion-${failedFeed.id}`).result(),
            WorkflowFailedError
          )
          const broken = await database.orm.public.Link.where({ url: 'https://example.org/broken' }).first()
          const successful = await database.orm.public.Link.where({ url: 'https://example.org/second' }).first()
          assert.equal(broken?.status, 'FAILED')
          assert.equal(broken?.attempts, 1)
          assert.equal(broken?.lastError, 'No extractable article')
          assert.equal(broken?.articleId, null)
          assert.equal(successful?.status, 'DONE')

          const disabled = await database.orm.public.Feed.select('id').create({
            active: false,
            createdById: user.id,
            name: 'Disabled',
            rss: 'https://example.org/disabled'
          })
          assert.deepEqual(await activities.discoverFeed(disabled.id), [])
        })
      } finally {
        service.close()
        await clientConnection?.close()
        await connection?.close()
        await database.close()
        await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`)
        await admin.end()
      }
    }
  )
})
