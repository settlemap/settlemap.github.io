# SettleMap Victoria (维州安居地图)

A map of safety news and information across Australia, in English and Chinese: police news, live emergencies, roads and transport, suburb crime rates and schools. Every item links back to its original source.

## Run locally

```sh
npm install
npm run update     # fetch the data once (first run takes a few minutes)
npm start          # http://localhost:4400
npm test           # unit and site tests
```

`server.mjs` serves `public/` and the generated files in `data/`. It doesn't fetch anything unless started with `REFRESH=1`. How the code is organised, how to add a source or a section, and the rules for changes: [CONTRIBUTING.md](CONTRIBUTING.md).

## Data

The scripts in `scripts/` each write one file to `data/`:

| Script | Writes | Source |
|---|---|---|
| `fetch.mjs` | `news.json` | Police news feeds, NSW RFS and Queensland Fire Department |
| `media.mjs` | `media.json` | Advisory RSS feeds whose licence allows it (news outlets' terms don't; see `scripts/media-feeds.mjs`) |
| `incidents.mjs` | `incidents.json` | 90-day archive of crime reports from the two files above |
| `roads.mjs` | `roads.json` | TransLink, Adelaide Metro, Main Roads WA, SA outback roads |
| `translate.mjs` | `translations.json` | Headline translations (Azure, DeepL, Google or MyMemory) |
| `hotspots.mjs` | `hotspots.json` | Digital Earth Australia hotspots |
| `air.mjs` | `air.json` | State air quality monitoring |
| `stats.mjs`, `areas.mjs` | `stats.json`, `areas.geojson` | State crime statistics agencies, ABS |
| `schools.mjs` | `schools.json` | State education departments |
| `crashes.mjs`, `cameras.mjs` | `crashes.json`, `cameras.json` | State road crash data, TfNSW cameras |
| `places.mjs` | `places.json` | OpenStreetMap police stations |
| `disruptions-vic.mjs` | `disruptions-vic.json` | Transport Victoria service alerts, with the stretch of line each covers (Trains and trams page) |
| `punctuality.mjs` | `punctuality-vic.json`, `punctuality-lines-vic.json` | Our own on-time count from Transport Victoria trip updates (How on time page) |
| `transport.mjs` | `transport-vic.json`, `lines-vic.json` | PTV GTFS timetable: stops, routes, lines in station order |

How often each source is read, its limits and the API keys: [docs/data-sources.md](docs/data-sources.md). The full list of sources, their terms and update status is on the site's `/sources` page.

## Logo and artwork

The commute map (`/commute/?to=monash&in=45`) reads `commute-vic.json`, built by `scripts/commute-to.mjs` from the PTV timetable with a reverse connection scan (`scripts/lib/reach.mjs`). For any address or map spot (`?at=lat,lng`), the same script writes `commute-at/`: a 1 km grid of destinations, and the page uses the nearest point (`public/lib/commute-at.js`). Home is `?from=lat,lng&fn=Name`. Other arrival times (`?when=7|8|10|sat`) read `commute-vic-<slot>.json` and `commute-at-<slot>/`, built with `SLOT=<slot>`. Car and bike (`?by=car|bike`) read `commute-vic-<mode>.json` and `commute-at-<mode>/`, built by `scripts/commute-road.mjs` against a local OSRM server (`scripts/osrm-build.sh`). /me/ (`scripts/me-page.mjs`, `public/me.js`) uses the home saved on the device. Its holidays come from `content/travel/holidays.json` (add each year's dates there, with the Grand Final Friday once announced), and its on-time figures from `punctuality-vic.json`, which `scripts/punctuality.mjs` adds a sample to every update run. Addresses are looked up with OpenStreetMap Nominatim only when the reader presses Search.

The compare page (`/compare/?s=brunswick,coburg`) lines up to five suburbs; which figures it shows, and how it picks the best and weakest, is in `public/lib/compare.js` (tested in `tests/compare.test.mjs`).

Detail pages draw their background in the browser: `public/lib/mosaic.js` paints a low-poly mosaic coloured by the page's data and shifts it as you scroll. Its colours are checked by `tests/mosaic-colours.test.mjs`. On `localhost` a small switch (bottom right, `public/lib/preview.js`) turns the glass and the motion on or off, to check the page as someone with Reduce Transparency or Reduce Motion sees it.

The logo is a simple low-poly Australia built from `public/states.geojson`. `node scripts/logo.mjs --png` rewrites `public/logo.svg` (header), `public/favicon.svg` and the PNG app icons (needs Google Chrome). `node scripts/au-poly.mjs` rewrites the background art on the About and Sources pages.

## Hosting

`.github/workflows/pages.yml` runs every 15 minutes on GitHub Actions:

1. `scripts/update.mjs` downloads the files the live site serves now (so the archives carry on), then refreshes what is due (intervals in [docs/data-sources.md](docs/data-sources.md)).
2. `scripts/build.mjs` puts `public/` and `data/` together in `dist/`, adds a page for each section path, `404.html`, `robots.txt` and `sitemap.xml`.
3. `dist/` is published to GitHub Pages.

On a push the workflow also runs `npm run check` first. API keys go in repository secrets, never in the code.

Set the repository variable `SITE_URL` to the site's address. The site must be served from the root of a domain (an organisation or user Pages site, or a custom domain), because it loads its files from `/`.
