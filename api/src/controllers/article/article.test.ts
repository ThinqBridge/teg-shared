import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { updateArticleSchema } from './article.schema'

const article = {
  author: 'Author',
  contentText: 'Article text',
  description: 'Description',
  id: '9f03e4ac-edd0-4e39-8470-91a03749ba73',
  imageUrl: 'https://example.org/image.jpg',
  language: 'en',
  siteName: 'Publication',
  title: 'Title'
}

describe('article editing input', () => {
  it('trims editable text and clears empty optional fields', () => {
    const result = updateArticleSchema.parse({ ...article, author: '  ', contentText: ' Text\n', title: ' Title ' })
    assert.equal(result.author, null)
    assert.equal(result.contentText, 'Text')
    assert.equal(result.title, 'Title')
    const cleared = updateArticleSchema.parse({ ...article, contentText: '', imageUrl: '' })
    assert.equal(cleared.contentText, null)
    assert.equal(cleared.imageUrl, null)
  })

  it('rejects missing, blank or overlong titles and invalid IDs', () => {
    for (const patch of [{ title: '' }, { title: ' \n' }, { title: 'a'.repeat(1001) }, { id: 'invalid' }]) {
      assert.equal(updateArticleSchema.safeParse({ ...article, ...patch }).success, false)
    }
    assert.equal(updateArticleSchema.safeParse({ ...article, title: undefined }).success, false)
    assert.equal(updateArticleSchema.safeParse({ ...article, title: 'a'.repeat(1000) }).success, true)
  })

  it('only accepts http(s) image URLs or no image', () => {
    for (const imageUrl of ['javascript:alert(1)', 'file:///tmp/image.png', 'not-a-url']) {
      assert.equal(updateArticleSchema.safeParse({ ...article, imageUrl }).success, false)
    }
    assert.equal(updateArticleSchema.safeParse({ ...article, imageUrl: null }).success, true)
  })

  it('enforces text limits and does not accept extraction, summary or audit overrides', () => {
    assert.equal(updateArticleSchema.safeParse({ ...article, contentText: 'a'.repeat(5_000_001) }).success, false)
    assert.deepEqual(
      updateArticleSchema.parse({
        ...article,
        contentHash: 'override',
        extractedAt: 'override',
        summary: 'override',
        updatedById: 'other-user'
      }),
      article
    )
  })
})
