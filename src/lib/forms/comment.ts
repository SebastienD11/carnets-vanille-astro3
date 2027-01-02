// A reader's comment. The site posts it with its own WordPress login, which could also publish it, sign it
// as someone else or date it, so only these four fields are ever passed on.
import { email, record, text } from './fields.ts'

export type WordPressComment = { post: number; author_name: string; author_email: string; content: string }

// WordPress's own limits.
const MAX_NAME = 245
const MAX_COMMENT = 65_525

export function parseComment(body: unknown): WordPressComment | null {
  const form = record(body)
  if (!form) return null

  // The form sends the id as text.
  const post = /^[1-9]\d{0,9}$/.test(String(form.post)) ? Number(form.post) : null
  const name = text(form.author_name, MAX_NAME)
  const address = email(form.author_email)
  const comment = text(form.content, MAX_COMMENT)
  if (!post || !name || !address || !comment) return null

  // Comments are plain text. WordPress does not clean HTML sent with an administrator's login.
  const content = comment.replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  return content.length <= MAX_COMMENT ? { post, author_name: name, author_email: address, content } : null
}
