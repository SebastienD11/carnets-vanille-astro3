// Unit tests for the newsletter and free extract forms. Run with `npm run test:unit`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseSubscriber } from '../src/lib/forms/newsletter.ts'
import { getSite } from '../src/lib/site.ts'

const { groups, groupSampleEbook } = getSite('fr').mailerlite
const signUp = (cv_source: string, group: string) => ({ email: 'anne@example.com', fields: { cv_source, name: 'Anne' }, groups: [group] })

test('the three forms of the site can sign people up, in both languages', () => {
  for (const lang of ['fr', 'en']) {
    const site = getSite(lang).mailerlite
    for (const body of [signUp('newsletterModal', site.groups[0].id), signUp('articleComment', site.groups[0].id), signUp('Banner Free Ebook', site.groupSampleEbook)]) {
      assert.deepEqual(parseSubscriber(body), body)
    }
  }
})

test('a sign-up cannot set a status or another field', () => {
  const body = signUp('newsletterModal', groups[0].id)
  const forged = { ...body, status: 'unsubscribed', ip_address: '1.1.1.1', fields: { ...body.fields, stripe_session_id: 'cs_live_x' } }
  assert.deepEqual(parseSubscriber(forged), body)
})

test('other groups, forms and malformed sign-ups are refused', () => {
  const body = signUp('newsletterModal', groups[0].id)
  const refused: unknown[] = [
    null, [], {},
    // The buyers of the ebook, whose MailerLite email holds the download link.
    signUp('newsletterModal', '94060244350535017'),
    signUp('newsletterModal', groupSampleEbook), signUp('Banner Free Ebook', groups[0].id),
    signUp('elsewhere', groups[0].id), signUp('constructor', groups[0].id),
    { ...body, groups: [] }, { ...body, groups: undefined }, { ...body, groups: groups[0].id }, { ...body, groups: [groups[0].id, groupSampleEbook] },
    { ...body, email: 'anne' }, { ...body, fields: { cv_source: 'newsletterModal' } }, { ...body, fields: null }
  ]
  for (const item of refused) assert.equal(parseSubscriber(item), null, JSON.stringify(item))
})
