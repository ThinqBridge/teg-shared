import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { createIdeaSchema } from './article.schema'

describe('idea creation input', () => {
  it('trims the title and idea text', () => {
    assert.deepEqual(createIdeaSchema.parse({ ideaText: '  My idea\n', title: ' An idea ' }), {
      ideaText: 'My idea',
      title: 'An idea'
    })
  })

  it('requires nonblank title and idea text', () => {
    for (const values of [
      {},
      { ideaText: 'Idea' },
      { title: 'Title' },
      { ideaText: 'Idea', title: ' \n ' },
      { ideaText: ' \n ', title: 'Title' }
    ]) {
      assert.equal(createIdeaSchema.safeParse(values).success, false)
    }
  })

  it('accepts the maximum lengths and rejects longer values', () => {
    const values = { ideaText: 'a'.repeat(50000), title: 'a'.repeat(300) }
    assert.equal(createIdeaSchema.safeParse(values).success, true)
    assert.equal(createIdeaSchema.safeParse({ ...values, title: `${values.title}a` }).success, false)
    assert.equal(createIdeaSchema.safeParse({ ...values, ideaText: `${values.ideaText}a` }).success, false)
  })

  it('does not allow input to override the article kind or creator', () => {
    assert.deepEqual(
      createIdeaSchema.parse({ createdById: 'other-user', ideaText: 'Idea', kind: 'LINK', title: 'Title' }),
      { ideaText: 'Idea', title: 'Title' }
    )
  })
})
