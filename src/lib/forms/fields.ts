// Checks shared by the forms that write to WordPress and MailerLite.

/** Trimmed text, or null when it is missing, empty or too long. */
export function text(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed && trimmed.length <= maxLength ? trimmed : null
}

/** Same rule as the forms in the browser (FormScript.astro). 100 characters is WordPress's limit. */
export function email(value: unknown): string | null {
  const address = text(value, 100)
  return address && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) ? address : null
}

export const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null

/** The JSON object sent by a form, or null. */
export async function readForm(request: Request): Promise<Record<string, unknown> | null> {
  if (request.headers.get('Content-Type') !== 'application/json') return null
  return record(await request.json().catch(() => null))
}

export const json = (body: unknown, status: number) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
