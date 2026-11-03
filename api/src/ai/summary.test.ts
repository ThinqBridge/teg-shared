import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { createArticleSummarizer } from './summary'
import { isCurrentSummary } from './summary.activity'

describe('DigitalOcean summaries through LangChain', () => {
  const article = { contentText: 'An article about a new public library.', language: 'en', title: 'Library opens' }

  function fixture(content: string, finishReason = 'stop'): typeof fetch {
    return async (input, init) => {
      const request = new Request(input, init)
      assert.equal(request.url, 'https://inference.do-ai.run/v1/chat/completions')
      assert.equal(request.headers.get('authorization'), 'Bearer test-model-key')
      const body = (await request.json()) as {
        max_tokens: number
        messages: { content: string; role: string }[]
        model: string
      }
      assert.equal(body.model, 'openai-gpt-oss-120b')
      assert.equal(body.max_tokens, 4096)
      assert.equal(body.messages[0]?.role, 'system')
      assert.deepEqual(JSON.parse(body.messages[1]!.content), article)
      return Response.json({
        choices: [{ finish_reason: finishReason, index: 0, message: { content, role: 'assistant' } }],
        id: 'summary-test',
        model: body.model,
        object: 'chat.completion',
        usage: { completion_tokens: 20, prompt_tokens: 80, total_tokens: 100 }
      })
    }
  }

  it('uses the configured provider and returns summary metadata', async () => {
    const summarize = createArticleSummarizer('test-model-key', fixture(' A new public library opened. '))
    assert.deepEqual(await summarize(article), {
      language: 'en',
      modelName: 'openai-gpt-oss-120b',
      promptVersion: 'article-summary-v1',
      summary: 'A new public library opened.',
      tokenCount: 100
    })
  })

  it('rejects empty and truncated model output', async () => {
    await assert.rejects(createArticleSummarizer('test-model-key', fixture(' '))(article), /empty summary/)
    await assert.rejects(
      createArticleSummarizer('test-model-key', fixture('Partial summary', 'length'))(article),
      /truncated/
    )
  })

  it('rejects empty or oversized source text before calling the provider', async () => {
    const summarize = createArticleSummarizer('test-model-key', async () => {
      assert.fail('Invalid source text must not reach the provider.')
    })
    await assert.rejects(summarize({ ...article, contentText: ' ' }), /no text/)
    await assert.rejects(summarize({ ...article, contentText: 'a'.repeat(100_001) }), /input limit/)
  })

  it('only reuses live summaries with matching source, model, and prompt', () => {
    const summary = {
      deletedAt: null,
      modelName: 'openai-gpt-oss-120b',
      promptVersion: 'article-summary-v1',
      sourceContentHash: 'a'.repeat(64)
    }
    assert.equal(isCurrentSummary(summary, summary.sourceContentHash), true)
    assert.equal(isCurrentSummary(null, summary.sourceContentHash), false)
    assert.equal(isCurrentSummary(summary, 'b'.repeat(64)), false)
    assert.equal(isCurrentSummary({ ...summary, deletedAt: new Date() }, summary.sourceContentHash), false)
    assert.equal(isCurrentSummary({ ...summary, modelName: 'old-model' }, summary.sourceContentHash), false)
    assert.equal(isCurrentSummary({ ...summary, promptVersion: 'old-prompt' }, summary.sourceContentHash), false)
  })
})
