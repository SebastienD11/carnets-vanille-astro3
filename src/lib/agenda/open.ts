// Opening an event of a list in place. <details> does the work; this unfolds it smoothly, puts the event in the
// address so it can be shared, and opens the one a link or the small calendar asks for. A card has nothing to open.
const MS = 200
const unfolding = new WeakMap<HTMLDetailsElement, Animation>()

const eventAt = (hash: string) => {
  const named = hash.length > 1 && document.getElementById(decodeURIComponent(hash.slice(1)))
  return named instanceof HTMLDetailsElement ? named : null
}

/** From the height it has now, so a second click halfway turns back. */
function unfold(details: HTMLDetailsElement, open: boolean) {
  const body = details.querySelector<HTMLElement>('.ag-body')
  const from = details.open ? (body?.offsetHeight ?? 0) : 0
  unfolding.get(details)?.cancel()
  details.open = true
  details.toggleAttribute('data-closing', !open)
  const end = () => {
    unfolding.delete(details)
    details.open = open
    details.removeAttribute('data-closing')
  }
  if (!body || matchMedia('(prefers-reduced-motion: reduce)').matches) return end()
  const height = (pixels: number) => ({ height: `${pixels}px`, overflow: 'clip' })
  const animation = body.animate([height(from), height(open ? body.offsetHeight : 0)], { duration: MS, easing: 'ease-out' })
  unfolding.set(details, animation)
  animation.onfinish = end
}

document.addEventListener('click', (event) => {
  const target = event.target as Element

  const summary = target.closest<HTMLElement>('[data-agenda] summary')
  if (summary) {
    const details = summary.parentElement as HTMLDetailsElement
    event.preventDefault()
    const open = !details.open || details.hasAttribute('data-closing')
    unfold(details, open)
    const { pathname, search, hash } = location
    if (open) history.replaceState(history.state, '', `#${details.id}`)
    else if (hash === `#${details.id}`) history.replaceState(history.state, '', pathname + search)
    return
  }

  // At once, before the browser goes there, so it arrives at the right height.
  const link = target.closest<HTMLAnchorElement>('[data-agenda] a[href^="#"]')
  const named = link && eventAt(link.hash)
  if (named) named.open = true
})

addEventListener('hashchange', () => {
  const named = eventAt(location.hash)
  if (!named || named.open) return
  named.open = true
  named.scrollIntoView()
})
