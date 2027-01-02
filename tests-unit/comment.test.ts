// Unit tests for the comment form. Run with `npm run test:unit`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseComment } from '../src/lib/forms/comment.ts'
import { readForm } from '../src/lib/forms/fields.ts'

const comment = { post: '6723', author_name: ' Anne ', author_email: 'anne@example.com', content: 'Merci !\nÀ bientôt' }

test('a comment keeps its four fields', () => {
  assert.deepEqual(parseComment(comment), {
    post: 6723,
    author_name: 'Anne',
    author_email: 'anne@example.com',
    content: 'Merci !\nÀ bientôt'
  })
})

test('a comment cannot publish itself, pose as Sarah or set anything else', () => {
  const forged = { ...comment, status: 'approved', author: 2, date: '2020-01-01', parent: 5, author_ip: '1.1.1.1', meta: { product_rating: 5 } }
  assert.deepEqual(parseComment(forged), parseComment(comment))
})

test('HTML in a comment stays text', () => {
  assert.equal(parseComment({ ...comment, content: 'J’ai <3 <script>x</script>' })?.content, 'J’ai &lt;3 &lt;script&gt;x&lt;/script&gt;')
})

test('incomplete or malformed comments are refused', () => {
  const refused: unknown[] = [
    null, [], 'text',
    { ...comment, post: '' }, { ...comment, post: '0' }, { ...comment, post: '-1' }, { ...comment, post: '6723/../users' }, { ...comment, post: { id: 1 } },
    { ...comment, author_name: ' ' }, { ...comment, author_name: 'a'.repeat(246) }, { ...comment, author_name: { raw: 'x' } },
    { ...comment, author_email: 'anne' }, { ...comment, author_email: 'a b@c.fr' }, { ...comment, author_email: undefined },
    { ...comment, content: '' }, { ...comment, content: { raw: 'x' } }, { ...comment, content: 'a'.repeat(65_526) }, { ...comment, content: '<'.repeat(30_000) }
  ]
  for (const body of refused) assert.equal(parseComment(body), null, JSON.stringify(body)?.slice(0, 80))
})

test('only a JSON object is read', async () => {
  const send = (body: string, type = 'application/json') => readForm(new Request('https://x.test', { method: 'POST', body, headers: { 'Content-Type': type } }))
  assert.deepEqual(await send('{"a":1}'), { a: 1 })
  for (const bad of [send('{"a":1}', 'text/plain'), send('{'), send('[]'), send('null')]) assert.equal(await bad, null)
})
