// The search panel at work: SearchDialog.astro loads this when the panel opens, or is about to.
import cone from '../../icons/search/cone.svg?raw'
import gull from '../../icons/search/gull.svg?raw'
import { openIndex, search, usefulWords, type SearchFile, type SearchIndex, type SearchPage } from './engine'

/** A shorter wait shows nothing, and the waiting screen stays long enough to be read. */
const WAIT_BEFORE_CONE = 1000
const CONE_AT_LEAST = 900
const LINE_EVERY = 2200
/** Screen readers hear the number of results once the reader stops typing. */
const SAY_AFTER = 700

type State = 'start' | 'loading' | 'results' | 'empty' | 'error'

export function startPanel(
  dialog: HTMLDialogElement,
  input: HTMLInputElement,
  firstList: Promise<SearchFile>,
  getList: () => Promise<SearchFile>
) {
  const find = <T extends HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!
  const all = <T extends HTMLElement>(selector: string) => [...dialog.querySelectorAll<T>(selector)]
  const status = find('[data-search-status]')
  const results = find('[data-search-results]')
  const lines = all('[data-search-line]')
  const lang = dialog.dataset.lang!

  all('[data-search-cone]').forEach((place) => (place.innerHTML = cone))
  find('[data-search-gull]').innerHTML = gull

  let index: SearchIndex | null = null
  let failed = false
  let shown = ''

  // ---- Screens ----

  let saying: ReturnType<typeof setTimeout> | undefined
  const say = (text: string, delay = SAY_AFTER) => {
    clearTimeout(saying)
    saying = setTimeout(() => (status.textContent = text), delay)
  }
  const titleOf = (state: State) => find(`[data-search-screen="${state}"] h2`).textContent!

  let turning: ReturnType<typeof setInterval> | undefined
  const show = (state: State) => {
    if (dialog.dataset.state === state) return
    dialog.dataset.state = state
    dialog.scrollTop = 0
    clearInterval(turning)
    if (state !== 'loading') return
    let line = 0
    const showLine = () => lines.forEach((element, number) => element.toggleAttribute('data-shown', number === line))
    showLine()
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    turning = setInterval(() => {
      line = (line + 1) % lines.length
      showLine()
    }, LINE_EVERY)
  }

  // ---- Waiting for the list ----

  let waiting: ReturnType<typeof setTimeout> | undefined
  let coneSince = 0
  const showCone = () => {
    coneSince = performance.now()
    show('loading')
    say(titleOf('loading'), 0)
  }
  const receive = (list: Promise<SearchFile>) =>
    list
      .then((file) => {
        index = openIndex(file)
      })
      .catch(() => {
        failed = true
      })
      .then(update)

  const retry = () => {
    if (!failed) return
    failed = false
    receive(getList())
    update()
  }

  // ---- Results ----

  // Saint-Malo never breaks at its hyphen, as in PlaceText.astro.
  const writeTitle = (element: Element, title: string) => {
    const parts = title.split(/((?:Mont-)?(?:Saint|Sainte|St)-\p{L}+)/u).map((part, number) => {
      if (number % 2 === 0) return part
      const name = document.createElement('span')
      name.className = 'whitespace-nowrap'
      name.textContent = part
      return name
    })
    element.replaceChildren(...parts)
  }

  const card = (page: SearchPage, first: boolean) => {
    // Without a photo, the best match is a row like the others.
    const best = first && page.photo
    const item = find<HTMLTemplateElement>(best ? '[data-search-best]' : '[data-search-row]').content.cloneNode(true) as DocumentFragment
    item.querySelector('a')!.href = page.href
    writeTitle(item.querySelector('[data-search-title]')!, page.title)
    const topic = item.querySelector('[data-search-topic]')
    if (topic) topic.textContent = page.topic
    const image = item.querySelector('img')!
    const file = best ? page.photo : page.thumb
    if (file) image.src = file
    else {
      const blank = document.createElement('span')
      blank.className = image.className
      image.replaceWith(blank)
    }
    return item
  }

  const showResults = (pages: SearchPage[]) => {
    // While typing, the same pages often come back: they stay as they are.
    const key = pages.map(({ href }) => href).join(' ')
    if (key !== shown) {
      shown = key
      results.replaceChildren(...pages.map((page, number) => card(page, number === 0)))
      dialog.scrollTop = 0
    }
    const { countOne, countMany } = dialog.dataset
    const count = pages.length === 1 ? countOne! : countMany!.replace('{count}', String(pages.length))
    find('[data-search-count]').textContent = count
    show('results')
    say(count)
  }

  const showNothing = (query: string) => {
    const text = find('[data-search-empty]')
    text.textContent = text.dataset.text!.replace('{query}', () => query)
    show('empty')
    say(`${titleOf('empty')} ${text.textContent}`)
  }

  function update() {
    const query = input.value.trim()
    const asked = usefulWords(query, lang).join('').length > 1
    if (asked && !index && !failed) {
      if (dialog.dataset.state !== 'loading') waiting ??= setTimeout(showCone, WAIT_BEFORE_CONE)
      return
    }
    clearTimeout(waiting)
    waiting = undefined
    if (asked && dialog.dataset.state === 'loading') {
      const left = coneSince + CONE_AT_LEAST - performance.now()
      if (left > 0) {
        waiting = setTimeout(() => {
          waiting = undefined
          update()
        }, left)
        return
      }
    }
    if (!asked) {
      show('start')
      say('', 0)
    } else if (!index) {
      show('error')
      say(titleOf('error'), 0)
    } else {
      const pages = search(index, query) ?? []
      if (pages.length > 0) showResults(pages)
      else showNothing(query)
    }
  }

  // ---- Reader ----

  input.addEventListener('input', update)
  dialog.addEventListener('cv:open', retry)
  find('[data-search-retry]').addEventListener('click', () => {
    // The button is about to go: the field keeps the keyboard in the panel.
    input.focus()
    retry()
    clearTimeout(waiting)
    waiting = undefined
    showCone()
  })
  find('form').addEventListener('submit', () => {
    // Puts the phone's keyboard away, so the results can be seen.
    if (matchMedia('(pointer: coarse)').matches) input.blur()
  })
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      // In a search field, some browsers would only empty it.
      event.preventDefault()
      dialog.close()
      return
    }
    if ((event.key !== 'ArrowDown' && event.key !== 'ArrowUp') || event.isComposing) return
    const items = [input, ...all('[data-search-item]').filter((item) => item.checkVisibility())]
    const position = items.indexOf(document.activeElement as HTMLInputElement)
    if (position < 0) return
    event.preventDefault()
    items[Math.max(0, Math.min(position + (event.key === 'ArrowDown' ? 1 : -1), items.length - 1))].focus()
  })

  receive(firstList)
  // The reader may have typed before this code arrived.
  update()
}
