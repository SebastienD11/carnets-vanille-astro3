# The calendar of events

`/agenda/` (French only) and the yellow block in the article `/evenements-saint-malo/`. Both are made by the
build. Nothing is added in WordPress: the block recognises the article by its id (`EVENTS_POST_ID`).
The French Home's tile "Les événements" opens the calendar, with the article's photo (`opens` in `src/lib/site.ts`).

## Where the events come from

1. `https://edito.carnetsvanille.com/agenda.json`, with a limit of 8 seconds.
2. If it does not answer, or the answer is not a valid list, or is empty while the last good list still has
   events to come: the last list the site published
   (`/data/agenda.json`), or `src/data/agenda.json` stored with the code, whichever is newer.

A build never fails because of Edito. The build log says which list was used (`[agenda]`). A wrong event is
left out, a wrong field is emptied, a photo that no longer exists is replaced by the events article's.
`src/lib/agenda/data.ts` describes the list.

A change in Edito shows after the next build, at night.

## An opened event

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
- Sold out this weekend: a bar under the cards. No event this weekend: Sarah's articles for rain or dry
  weather, then the next three events. Rain is 1 mm or more on either day.
- The small calendars mark every day left of an event of 14 days or less, wherever the page shows it.
- Under this weekend, always: the card that leads to the events article, with its current title and its main photo,
  or another of its photos when an event or an idea already shows that one.
- No photo appears twice on the page while another is available.

The page also holds the next two periods (Sunday, next week). `stages.js` picks the right one before anything
is painted, and hides what is over. So it stays right for about a week without a build. After that the top
of the page becomes "L’agenda de Saint-Malo et autour", without a weekend.

## Looking at another day or another list

Outside production builds only:

```sh
AGENDA_TODAY=2027-01-07 npm run dev
AGENDA_FILE=tests-unit/agenda-sample.json npm run dev
```

`npm run test:unit` covers the rules, `tests/agenda.spec.ts` the page.
