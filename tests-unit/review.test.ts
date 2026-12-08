// Unit tests for reviews sent from the download page. Run with `npm run test:unit`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseReview, wordPressComment } from '../src/lib/downloads/review.ts'

const valid = {
  session_id: 'cs_live_aaaaaaaaaaaaaaaa',
  product: 'ebook-saint-malo',
  name: '  Claire Martin ',
  rating: 4,
  comment: ' Très utile pendant notre séjour. '
}

test('accepts a valid review and trims text', () => {
  const review = parseReview(valid)
  assert.ok(review)
  assert.equal(review.product.key, 'ebook-saint-malo')
  assert.equal(review.name, 'Claire Martin')
  assert.equal(review.comment, 'Très utile pendant notre séjour.')
})

test('rejects bad input', () => {
  assert.equal(parseReview(null), null)
  assert.equal(parseReview('text'), null)
  assert.equal(parseReview({ ...valid, session_id: 'nope' }), null)
  assert.equal(parseReview({ ...valid, product: 'unknown' }), null)
  assert.equal(parseReview({ ...valid, name: ' ' }), null)
  assert.equal(parseReview({ ...valid, name: 'x'.repeat(101) }), null)
  assert.equal(parseReview({ ...valid, comment: '' }), null)
  assert.equal(parseReview({ ...valid, comment: 'x'.repeat(5001) }), null)
  assert.equal(parseReview({ ...valid, rating: 0 }), null)
  assert.equal(parseReview({ ...valid, rating: 6 }), null)
  assert.equal(parseReview({ ...valid, rating: 4.5 }), null)
  assert.equal(parseReview({ ...valid, rating: '5' }), null)
})

test('the WordPress comment uses the Stripe email and the right page per Stripe mode', () => {
  const review = parseReview(valid)!
  assert.deepEqual(wordPressComment(review, 'claire@example.com', true), {
    post: 10826,
    author_name: 'Claire Martin',
    author_email: 'claire@example.com',
    content: 'Très utile pendant notre séjour.',
    meta: { product_rating: 4 }
  })
  assert.equal(wordPressComment(review, 'claire@example.com', false).post, 10909)
})

test('extra fields from the browser never reach WordPress', () => {
  const review = parseReview({
    ...valid,
    status: 'approved',
    author_email: 'evil@example.com',
    post: 1
  })!
  const comment = wordPressComment(review, 'claire@example.com', true) as Record<string, unknown>
  assert.equal(comment.status, undefined)
  assert.equal(comment.author_email, 'claire@example.com')
  assert.equal(comment.post, 10826)
})
