// Sign-ups to MailerLite. Each form of the site may only add people to its own groups.
import { getSite } from '../site.ts'
import { email, record, text } from './fields.ts'

export type Subscriber = { email: string; fields: { cv_source: string; name: string }; groups: string[] }

const newsletters = ['fr', 'en'].map((lang) => getSite(lang).mailerlite)

// The key is the `cv_source` sent by the form, see FormScript.astro.
const GROUPS = new Map<unknown, string[]>([
  ['newsletterModal', newsletters.map(({ groups }) => groups[0].id)],
  ['articleComment', newsletters.flatMap(({ groups }) => groups.map(({ id }) => id))],
  ['Banner Free Ebook', newsletters.map(({ groupSampleEbook }) => groupSampleEbook)]
])

export function parseSubscriber(body: unknown): Subscriber | null {
  const form = record(body)
  const fields = record(form?.fields)
  if (!form || !fields) return null

  const address = email(form.email)
  const name = text(fields.name, 100)
  const allowed = GROUPS.get(fields.cv_source)
  const group = Array.isArray(form.groups) && form.groups.length === 1 ? form.groups[0] : null
  if (!address || !name || !allowed?.includes(group)) return null

  return { email: address, fields: { cv_source: fields.cv_source as string, name }, groups: [group] }
}
