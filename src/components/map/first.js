// Runs right after the map page's content, before it is painted (MapView.astro puts it in the page as it is).
// Shows what the address asks for, and leaves out the events that are over. lib/map/app.ts does the rest.
;(function () {
  var root = document.currentScript.previousElementSibling
  var asked = new URLSearchParams(location.search)
  var today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  var all = function (selector) {
    return [].slice.call(root.querySelectorAll(selector))
  }
  if (/^\d{4}-\d\d-\d\d$/.test(today)) {
    all('.mp-event').forEach(function (event) {
      if (event.dataset.end < today) event.remove()
    })
    all('[data-month-chip]').forEach(function (chip) {
      if (!root.querySelector('.mp-event[data-month="' + chip.dataset.monthChip + '"]')) chip.remove()
    })
    if (!root.querySelector('.mp-event')) all('[data-filter="evenements"]').forEach(function (chip) { chip.remove() })
  }
  root.dataset.ready = ''
  var event = all('.mp-event').filter(function (event) { return event.dataset.id === asked.get('sortie') && event.dataset.lat })[0]
  var type = event ? 'evenements' : asked.get('type')
  var chip = type && all('[data-filter]').filter(function (chip) { return chip.dataset.filter === type })[0]
  if (chip) {
    root.dataset.type = type
    all('[data-filter]').forEach(function (other) { other.setAttribute('aria-pressed', String(other === chip)) })
  }
  var months = all('[data-month-chip]')
  var month = months.filter(function (chip) { return chip.dataset.monthChip === (event ? event.dataset.month : asked.get('mois')) })[0] || months[0]
  if (month) month.setAttribute('aria-pressed', 'true')
  all('.mp-event').forEach(function (event) { event.hidden = !!month && event.dataset.month !== month.dataset.monthChip })
  var place = asked.get('lieu') && document.getElementById(asked.get('lieu'))
  if (place && place.tagName === 'DETAILS' && root.contains(place)) {
    place.open = true
    place.parentNode.dataset.current = ''
    root.dataset.open = ''
  }
})()
