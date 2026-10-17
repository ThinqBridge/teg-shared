import type { Client } from '@temporalio/client'

import { and } from '@prisma/orm-postgres/orm-client'
import { WorkflowExecutionAlreadyStartedError, WorkflowIdReusePolicy } from '@temporalio/client'
import { Temporal } from 'temporal-polyfill'

import type { db } from '../prisma'

export async function dispatchPendingFeeds(database: typeof db, client: Client, taskQueue: string) {
  const feeds = await database.orm.public.Feed.where((f) =>
    and(f.active.eq(true), f.deletedAt.isNull(), f.attempts.eq(0), f.nextFetchAt.lte(Temporal.Now.instant()))
  )
    .select('id')
    .orderBy([(f) => f.createdAt.asc(), (f) => f.id.asc()])
    .limit(100)
    .all()
  for (const feed of feeds) {
    await startFeedExtraction(client, feed.id, taskQueue)
  }
}

export async function startFeedExtraction(client: Client, feedId: string, taskQueue: string) {
  try {
    await client.workflow.start('feedIngestionWorkflow', {
      args: [feedId],
      taskQueue,
      workflowId: `feed-ingestion-${feedId}`,
      workflowIdReusePolicy: WorkflowIdReusePolicy.ALLOW_DUPLICATE
    })
    return { alreadyRunning: false }
  } catch (error) {
    if (!(error instanceof WorkflowExecutionAlreadyStartedError)) throw error
    return { alreadyRunning: true }
  }
}
