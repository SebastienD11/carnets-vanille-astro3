// Opening an event in place. <details> does the work; this keeps the page still around it, puts the event in
// the address so it can be shared, and opens the one a link or the small calendar asks for.
const eventAt = (hash: string) => {
  const named = hash.length > 1 && document.getElementById(decodeURIComponent(hash.slice(1)))
  return named instanceof HTMLDetailsElement ? named : null
}

document.addEventListener('click', (event) => {
  const target = event.target as Element

  const summary = target.closest<HTMLElement>('[data-agenda] summary')
  if (summary) {
    const details = summary.parentElement as HTMLDetailsElement
    event.preventDefault()
    // An opened card takes the whole width and moves its neighbours. What was pressed stays where it is.
    const before = summary.getBoundingClientRect().top
    details.open = !details.open
    const moved = summary.getBoundingClientRect().top - before
    if (moved) scrollBy({ top: moved, behavior: 'instant' })
    const { pathname, search, hash } = location
    if (details.open) history.replaceState(history.state, '', `#${details.id}`)
    else if (hash === `#${details.id}`) history.replaceState(history.state, '', pathname + search)
    return
  }

  // Before the browser goes there, so it arrives at the right height.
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
