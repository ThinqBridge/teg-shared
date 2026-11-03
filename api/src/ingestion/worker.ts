import { Client, Connection } from '@temporalio/client'
import { NativeConnection, Worker } from '@temporalio/worker'
import { setTimeout } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

import { createArticleSummarizer } from '../ai/summary'
import { createSummaryActivity } from '../ai/summary.activity'
import { env } from '../env'
import { db } from '../prisma'
import { createIngestionActivities } from './activities'
import { dispatchPendingFeeds } from './dispatcher'

const connection = await NativeConnection.connect({ address: env.TEMPORAL_ADDRESS })
const clientConnection = await Connection.connect({ address: env.TEMPORAL_ADDRESS })
const client = new Client({ connection: clientConnection, namespace: env.TEMPORAL_NAMESPACE })
const extension = import.meta.url.endsWith('.ts') ? 'ts' : 'js'
const worker = await Worker.create({
  activities: {
    ...createIngestionActivities(db, env.SERVICE_URL),
    summarizeArticle: createSummaryActivity(db, createArticleSummarizer(env.MODEL_ACCESS_KEY))
  },
  connection,
  maxConcurrentActivityTaskExecutions: 5,
  namespace: env.TEMPORAL_NAMESPACE,
  taskQueue: env.TEMPORAL_TASK_QUEUE,
  workflowsPath: fileURLToPath(new URL(`./workflows.${extension}`, import.meta.url))
})
const shutdown = new AbortController()
const stop = () => shutdown.abort()
process.once('SIGINT', stop)
process.once('SIGTERM', stop)

async function dispatch() {
  while (!shutdown.signal.aborted) {
    try {
      await dispatchPendingFeeds(db, client, env.TEMPORAL_TASK_QUEUE)
    } catch (error) {
      console.error('Feed workflow dispatch failed; pending feeds will be retried.', error)
    }
    try {
      await setTimeout(2000, undefined, { signal: shutdown.signal })
    } catch (error) {
      if (!shutdown.signal.aborted) throw error
    }
  }
}

console.log(`Temporal ingestion worker ready on ${env.TEMPORAL_TASK_QUEUE}.`)
try {
  await worker.runUntil(async () => {
    await dispatch()
  })
} finally {
  shutdown.abort()
  process.removeListener('SIGINT', stop)
  process.removeListener('SIGTERM', stop)
  await clientConnection.close()
  await connection.close()
  await db.close()
}
