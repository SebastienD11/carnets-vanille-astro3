// Reviews sent from the download page. Only a buyer of the product may review it, and only
// these fields reach WordPress (the browser never sees WordPress credentials).
// No runtime imports besides relative .ts files, so Node can run the unit tests.
import { findProductByKey, type DownloadProduct } from './products.ts'
import { isSessionId } from './purchases.ts'

export type ReviewInput = {
  sessionId: string
  product: DownloadProduct
  name: string
  rating: number
  comment: string
}

export function parseReview(body: unknown): ReviewInput | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>

  const sessionId = typeof b.session_id === 'string' ? b.session_id : ''
  const product = typeof b.product === 'string' ? findProductByKey(b.product) : undefined
  const name = typeof b.name === 'string' ? b.name.trim() : ''
  const comment = typeof b.comment === 'string' ? b.comment.trim() : ''
  const rating = typeof b.rating === 'number' ? b.rating : NaN

  if (!isSessionId(sessionId) || !product) return null
  if (!name || name.length > 100) return null
  if (!comment || comment.length > 5000) return null
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return null

  return { sessionId, product, name, rating, comment }
}

// Body for POST /wp-json/wp/v2/comments, in the shape the old download app sent.
// The email comes from Stripe, not from the form.
export function wordPressComment(review: ReviewInput, email: string, livemode: boolean) {
  return {
    post: livemode ? review.product.wpPageId.live : review.product.wpPageId.test,
    author_name: review.name,
    author_email: email,
    content: review.comment,
    meta: { product_rating: review.rating }
  }
}
