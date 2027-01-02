// Newsletter sign-ups and requests for the free extract.
import MailerLite from '@mailerlite/mailerlite-nodejs'
import type { APIRoute } from 'astro'
import { env } from '../../lib/env'
import { json, readForm } from '../../lib/forms/fields'
import { parseSubscriber } from '../../lib/forms/newsletter'

export const prerender = false

export const POST: APIRoute = async ({ request }) => {
  const subscriber = parseSubscriber(await readForm(request))
  if (!subscriber) return json({ error: 'Invalid sign-up' }, 400)
  if (!env.MAILERLITE_KEY) return json({ error: 'Not configured' }, 500)

  try {
    await new MailerLite({ api_key: env.MAILERLITE_KEY }).subscribers.createOrUpdate(subscriber)
    // MailerLite's reply describes the subscriber, who may not be the person typing. It stays here.
    return json({ ok: true }, 200)
  } catch (error: any) {
    const status = error.response?.status || 502
    console.error('MailerLite refused the sign-up', status)
    return json({ error: 'Could not save the sign-up' }, status)
  }
}
