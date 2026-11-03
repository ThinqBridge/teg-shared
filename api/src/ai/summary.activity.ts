import { Temporal } from 'temporal-polyfill'

import type { db } from '../prisma'
import type { ArticleSummarizer } from './summary'

import { summaryModelName, summaryPromptVersion } from './summary'

export function createSummaryActivity(database: typeof db, summarize: ArticleSummarizer) {
  return async function summarizeArticle(articleId: string) {
    const article = await database.orm.public.Article.where({ id: articleId }).include('summary').first()
    if (!article || article.deletedAt) return null
    if (isCurrentSummary(article.summary, article.contentHash)) return article.summary!.id
    if (!article.contentText?.trim() || !article.contentHash) throw new Error('Article has no extracted content.')
    const result = await summarize({
      contentText: article.contentText,
      language: article.language,
      title: article.title
    })
    return database.transaction(async (tx) => {
      await tx.orm.public.Article.where({ id: articleId }).updateAll({ updatedAt: Temporal.Now.instant() })
      const current = await tx.orm.public.Article.where({ id: articleId }).include('summary').first()
      if (!current || current.deletedAt) return null
      if (
        current.contentHash !== article.contentHash ||
        current.contentText !== article.contentText ||
        current.title !== article.title ||
        current.language !== article.language
      )
        throw new Error('Article changed during summary generation; retrying.')
      if (isCurrentSummary(current.summary, current.contentHash)) return current.summary!.id
      const now = Temporal.Now.instant()
      if (current.summary) {
        await tx.orm.public.Summary.where({ id: current.summary.id }).updateAll({
          ...result,
          deletedAt: null,
          deletedById: null,
          embeddedAt: null,
          embedding: null,
          embeddingModel: null,
          generatedAt: now,
          sourceContentHash: article.contentHash!,
          updatedAt: now,
          updatedById: current.updatedById ?? current.createdById,
          version: current.summary.version + 1
        })
        return current.summary.id
      }
      const summary = await tx.orm.public.Summary.select('id').create({
        ...result,
        articleId,
        createdById: current.createdById,
        sourceContentHash: article.contentHash!
      })
      return summary.id
    })
  }
}

export function isCurrentSummary(
  summary: {
    deletedAt: unknown
    modelName: string
    promptVersion: string
    sourceContentHash: string
  } | null,
  contentHash: null | string
) {
  return Boolean(
    summary &&
    !summary.deletedAt &&
    summary.sourceContentHash === contentHash &&
    summary.modelName === summaryModelName &&
    summary.promptVersion === summaryPromptVersion
  )
}
