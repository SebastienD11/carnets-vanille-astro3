# The map of places

`/carte/`, `/en/map/` and the small maps in the articles. Both are made by the build. Nothing is added in
WordPress. For the other languages, see [AGENDA.md](AGENDA.md#in-another-language).

## Where the places come from

1. `https://edito.carnetsvanille.com/places.json`, with a limit of 8 seconds.
2. If it does not answer, or the answer is not a valid list, or is empty: the last list the site published
   (`/data/places.json`), or `src/data/places.json` stored with the code, whichever is newer.

A build never fails because of Edito. The build log says which list was used (`[places]`). A wrong place is left
out, a wrong field is emptied. `src/lib/map/places.ts` describes the list. Events come from the calendar's list,
see [AGENDA.md](AGENDA.md).

**With fewer than 12 places (`ENOUGH`) there is no map**: no page, no small map, and no link to it anywhere. The
links are added in `src/lib/linkedSite.ts` (header, mobile menu, Home, footer) and `src/lib/search/sources.ts` (search).

## The page

- The list is in the page itself. Without scripts, or when the map does not load, it still has everything.
- The address says what is shown: `type`, `q`, `lieu` (the open place), `mois`, `sortie` (one event), `article`
  (only the places of that article). `components/map/first.js` follows it before anything is painted,
  `lib/map/app.ts` after that.
- Events without a position are in the list and not on the map. Those that are over disappear without a build.
- `lib/map/layout.ts` decides what fits: photo, icon or dot, and where names go. The sizes are also in
  `styles/map.css`: change both.
- The wheel scrolls the page. Ctrl or ⌘ with the wheel zooms.

## The small maps in the articles

An article with three places or more gets one after its first paragraph. It is a picture with links on it: no
script, and an article without a map loads nothing more than before.

Places are numbered in the order of the headings that name them, and these headings get the same number. A heading
that names several places, or asks a question, gets none. With more than 12 places, only those with a heading are
shown. The rules are in `lib/map/article.ts`.

## The map data

Our own files, in `public/tuiles/<version>/`: 1,732 files, 7.6 MB, from Cap Fréhel to Mont-Saint-Michel. They come
from OpenStreetMap through the daily Protomaps build. The licence (ODbL) asks for one thing: "© OpenStreetMap"
stays visible on every map.

To refresh them, once a year is plenty:

```sh
npm install --no-save pmtiles @mapbox/vector-tile pbf
node scripts/generate-map-tiles.mjs 20270101   # a day of the last week
```

They go in a new folder, named after that day. Put that name in `TILES_VERSION` (`src/lib/map/style.ts`) and delete
the old folder. Browsers keep the tiles for a year, which is why the folder changes name.

Colours and line widths are in `src/lib/map/style.ts`, for the page and for the pictures in the articles.

Each kind of place has its colour in `src/styles/map.css`, from the palette of the site: restaurants deep blue
(lighter in dark mode), things to see turquoise, children sand, beaches cream, hotels, parking and shops white, events
yellow. The icon always says the kind too. The numbers in the articles and on the small maps are all deep blue.

## Looking at another list

Outside production builds only:

```sh
PLACES_FILE=tests-unit/places-sample.json AGENDA_FILE=tests-unit/agenda-sample.json npm run dev
```

To show the map on a review site before Sarah has kept 12 places, `PLACES_EXAMPLE=<file>` stands in for the real list
until Edito gives 12 places or more. `/data/places.json` keeps the real one. In production it does nothing.

The sample list is made up from old articles, for tests only. `npm run test:unit` covers the rules,
`tests/map.spec.ts` the page.
