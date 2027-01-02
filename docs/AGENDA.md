# The calendar of events

`/agenda/`, `/en/events/` and the yellow block in the article `/evenements-saint-malo/`. Both are made by the
build. Nothing is added in WordPress: the block recognises the article by its id (`EVENTS_POST_ID`).
The French Home's tile "Les événements" opens the calendar, with the article's photo (`opens` in `src/lib/site.ts`).

## Where the events come from

1. `https://edito.carnetsvanille.com/agenda.json`, with a limit of 8 seconds.
2. If it does not answer, or the answer is not a valid list, or is empty while the last good list still has
   events to come: the last list the site published
   (`/data/agenda.json`), or `src/data/agenda.json` stored with the code, whichever is newer.

A build never fails because of Edito. The build log says which list was used (`[agenda]`). A wrong event is
left out, a wrong field is emptied, a photo that no longer exists is replaced by another one of the same town.
`src/lib/agenda/data.ts` describes the list.

A change in Edito shows after the next build, at night.

## An event on the page

- A card with its photo (`EventCard.astro`): the weekend, "Et bientôt", "Sur plusieurs semaines", "Les grands
  rendez-vous". Everything is on it, nothing opens. Three on a line when their number is a multiple of three, two
  otherwise, and the last one of an odd number takes the whole line. `agenda.css` counts them, as `stages.js` may
  remove one.
- A row that opens in place (`EventRow.astro`, `open.ts`): the months, and the bars under the cards of the weekend.

`/agenda/#event` leads to its card, or opens its row. The yellow label of a card says the day and the first hour, so its
clock line only adds the last one (`whenOf`, `dated`), or is left out.

One line for each thing known: hours, place, price, age, inside or outside (`src/lib/agenda/facts.ts` writes them,
`EventFacts.astro` shows them, the event's data for search engines and its calendar file say the same). What Edito
leaves empty has no line, and is never guessed:

- `hours` changes with the day: a small table. `to` empty: only the start is known, and only the start shows.
- `age` empty is unknown: no line. An age without `min` and `max` is "Tout public".
- "Voir sur la carte" opens the map on the event (`?sortie=`). It needs a position, and a map page (docs/CARTE.md).

## What shows when

- This weekend is the coming one from Monday, the current one on Saturday and Sunday. An event counts when it
  is on during the weekend, long ones included.
- 15 days or more: "Sur plusieurs semaines". Two days or more and named in a heading of the events article:
  "Les grands rendez-vous". The rest: the months. Each event is in one place only.
- This weekend: three cards. The other events, and those sold out, are bars under them. No event this weekend: Sarah's articles for rain or dry
  weather, then the next three events. Rain is 1 mm or more on either day.
- The small calendars mark every day left of an event of 14 days or less, wherever the page shows it.
- Under this weekend, always: the card that leads to the events article, with its current title and its main photo,
  or another of its photos when an event or an idea already shows that one.
- An event never shows another town: its own photo, then another one of its town (`src/lib/agenda/townPhotos.ts`), then
  its own again. The same in every language.

The page also holds the next two periods (Sunday, next week). `stages.js` picks the right one before anything
is painted, and hides what is over. So it stays right for about a week without a build. After that the top
of the page becomes "L’agenda de Saint-Malo et autour", without a weekend.

## In another language

The page, the map (`/en/map/`) and the small maps are the same code in every language. Nothing is translated by a
machine:

- The words of the page are in `src/i18n/ui.ts` (`agenda.`, `event.`, `map.`). A missing one stops the build: these
  pages never fall back on French.
- Days, hours, prices, ages, inside or outside are written from Edito's fields. So are the usual price names (Adulte,
  Enfant, Réduit).
- Sarah's texts come from Edito, translated and approved: `i18n.en` of an event (`name`, `words`, `priceNote`,
  `priceLabels`), of the list (`phrase`), of a place (`sub`, `words`). Without a translation a name stays French, marked
  `lang="fr"`; any other text is left out. When a price name is missing, the prices become "€5 to €7.50".
- Edito names every article by its French address. `src/lib/pairing.ts` finds the other version. An article without one
  is left out. Two links lead to the French article instead and say "in French": a place's, and the events article's.
- An article's small map has the same picture, places and numbers as the French one. The headings that clearly name a
  place get its number (`numbersIn` in `src/lib/map/article.ts`); the other numbers open the map.

To add a language: its texts in `ui.ts`, its dates in `lib/agenda/dates.ts`, its tag in `i18n/say.ts`, its addresses in
`lib/agenda/path.ts` and `lib/map/path.ts`, its page files beside `src/pages/en/events/` and `src/pages/en/map/`, and
the kinds of places in its headings (`KIND_WORDS`). `tests-unit/i18n.test.ts` says what is missing.

## Looking at another day or another list

Outside production builds only:

```sh
AGENDA_TODAY=2027-01-07 npm run dev
AGENDA_FILE=tests-unit/agenda-sample.json npm run dev
```

`npm run test:unit` covers the rules, `tests/agenda.spec.ts` the page, `tests/english.spec.ts` the
English pages.
