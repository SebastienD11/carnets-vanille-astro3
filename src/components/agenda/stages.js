// Runs right after the calendar, before it is painted (AgendaStages.astro puts it in the page as it is).
// The page was made on some day. This shows what fits today in Saint-Malo: the right weekend, and nothing that
// is over. It also opens the event named in the address. Without it, the page stays as it was made.
;(function () {
  var root = document.currentScript.previousElementSibling
  var today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  if (/^\d{4}-\d\d-\d\d$/.test(today)) {
    var stages = [].slice.call(root.children)
    var index = 0
    while (index < stages.length - 1 && stages[index].dataset.until < today) index++
    if (index > 0) stages[0].replaceChildren(stages[index].content)
    // No build for a long time: the weekend is over and nothing is known of this one.
    if (stages[index].dataset.until < today) {
      root.querySelectorAll('[data-weekend]').forEach(function (element) {
        element.remove()
      })
      root.querySelectorAll('[data-late]').forEach(function (element) {
        element.textContent = element.dataset.late
      })
    }
    stages[0].querySelectorAll('[data-ends]').forEach(function (element) {
      if (element.dataset.ends < today) element.remove()
    })
    stages[0].querySelectorAll('[data-with-events]').forEach(function (element) {
      if (!element.querySelector('[data-ends]')) element.remove()
    })
    stages[0].querySelectorAll('[data-chip]').forEach(function (chip) {
      if (!document.getElementById(chip.hash.slice(1))) chip.parentNode.remove()
    })
    stages[0].querySelectorAll('[data-day]').forEach(function (element) {
      var day = element.dataset.day
      // A day that is over is no longer marked.
      if (day < today && element.tagName === 'A') {
        var plain = document.createElement('span')
        plain.dataset.day = day
        plain.textContent = Number(day.slice(8))
        element.replaceWith(plain)
        element = plain
      }
      element.toggleAttribute('data-past', day < today)
      if (day === today) element.setAttribute('aria-current', 'date')
      else element.removeAttribute('aria-current')
    })
  }
  var named = location.hash && document.getElementById(location.hash.slice(1))
  if (named && named.tagName === 'DETAILS') named.open = true
})()
