import { ApplicationFailure, proxyActivities } from '@temporalio/workflow'

import type { createSummaryActivity } from '../ai/summary.activity'
import type { createIngestionActivities } from './activities'

const { discoverFeed, extractArticle } = proxyActivities<ReturnType<typeof createIngestionActivities>>({
  retry: {
    backoffCoefficient: 2,
    initialInterval: '5 seconds',
    maximumAttempts: 5,
    maximumInterval: '5 minutes'
  },
  startToCloseTimeout: '2 minutes'
})

const { summarizeArticle } = proxyActivities<{ summarizeArticle: ReturnType<typeof createSummaryActivity> }>({
  retry: {
    backoffCoefficient: 2,
    initialInterval: '5 seconds',
    maximumAttempts: 5,
    maximumInterval: '5 minutes'
  },
  startToCloseTimeout: '2 minutes'
})

export async function feedIngestionWorkflow(feedId: string) {
  const links = await discoverFeed(feedId)
  let extracted = 0
  let failed = 0
  for (let offset = 0; offset < links.length; offset += 5) {
    const results = await Promise.allSettled(
      links.slice(offset, offset + 5).map(async (id) => {
        const articleId = await extractArticle(id)
        if (articleId) await summarizeArticle(articleId)
        return articleId
      })
    )
    for (const result of results) {
      if (result.status === 'rejected') failed++
      else if (result.value) extracted++
    }
  }
  if (failed)
    throw ApplicationFailure.nonRetryable(
      `${failed} article extractions or summaries failed; ${extracted} succeeded. See activity failures and link errors.`,
      'ArticleProcessingFailed'
    )
  return { discovered: links.length, extracted }
}
