# SettleMap Victoria (维州安居地图)

Every Victorian suburb and council on one map, in English and Chinese: crime, crashes, bushfire and flood controls, rent, schools, health, air and beaches, bins and council services, train, tram and bus timetables with on-time records, live train and tram notices, road incidents and police news. Also: suburb comparison, a commute map, a wildlife map with the animals seen around each suburb, our own on-time counts for Melbourne trains, trams and buses, one page per school and per emergency department (with waiting times), places to visit, driving rules and first steps for newcomers. Every item names and links its original source.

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
| `roads.mjs` | `roads.json`, `road-history-vic.json` | VicTraffic, TransLink, Adelaide Metro, Main Roads WA, SA outback roads; Victorian flooding, hazards and landslips are also kept for 400 days |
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
| `beaches-vic.mjs` | `beaches-vic.json` | EPA Victoria beach water samples against the swimming standard |
| `air-epa.mjs` | `air-epa-vic.json`, `air-history-vic.json` | EPA Victoria live PM2.5, and our own daily record of it |
| `fuel-vic.mjs` | `fuel-vic.json`, `fuel-history-vic.json` | Service Victoria's Servo Saver fuel prices, and our own daily record of the lowest and middle price |
| `liquor-vic.mjs`, `pokies-vic.mjs`, `psr-vic.mjs` | `liquor-vic.json`, `pokies-vic.json`, `psr-vic.json` | Liquor Control Victoria licences, VGCCC poker machine losses, EPA Priority Sites Register |
| `bins-casey.mjs` | `bins-casey.json` | City of Casey bin collection areas |
| `council-open.mjs` | `rents-lga-vic.json`, `waste-vic.json`, `places-council.json` | Homes Victoria rents and affordable leases by council, EPA local government waste data, Casey and Ballarat places |
| `news-council.mjs` | `news-council.json` | Council news headlines (title, date and link only), kept as our own record |

How often each source is read, its limits and the API keys: [docs/data-sources.md](docs/data-sources.md). The full list of sources, their terms and update status is on the site's `/sources` page.

## Councils, records and feeds

- Council pages (`/vic/council/<council>/`, `scripts/council-pages.mjs`) are built from the suburb records grouped by each suburb's centre council, plus the council files above. Ballarat's bin day lookup runs in the reader's browser against the council's own open data (`public/lib/bin-lookup.js`).
- Each council has an RSS feed (`/vic/council/<council>/feed.xml`, `scripts/lib/council-feed.mjs`): PTV notices on the lines that serve it and its own news headlines.
- `/vic/records/` (`scripts/records-page.mjs`) lists what we record ourselves because the official feeds keep no past, and charts it once a record holds a week.
- Every run, `scripts/archive.mjs` copies our own records to the `data-archive` branch once a day and the government files we read once a month (`ops/archive-README.md`).
- Residents' answers on suburb pages go to a Cloudflare Worker with a D1 database (`ops/feedback/`). It stores no names, contact details or network addresses, only a one-way code to count each person once.

## Logo and artwork

The wildlife map is a mode of the home map (`/wildlife/`): GBIF's hexagon tiles, filtered the same way, with the suburb list from `/wildlife/index.json`. The suburb Wildlife section reads `/wildlife/vic/<slug>.json`, which the build splits from `wildlife-vic.json`. Opening an animal reads `/wildlife/sp/<key>.json` (photo and introduction, from `scripts/wildlife-media.mjs`). Searching one animal reads `/wildlife/species.json` (names, statewide months from `scripts/wildlife-months.mjs`, top suburbs). That file comes from `scripts/wildlife.mjs`, run by hand on the laptop (about 1.5 hours the first time, cached in `data/wildlife-cache.json` after that).

The commute map (`/commute/?to=monash&in=45`) reads `commute-vic.json`, built by `scripts/commute-to.mjs` from the PTV timetable with a reverse connection scan (`scripts/lib/reach.mjs`). For any address or map spot (`?at=lat,lng`), the same script writes `commute-at/`: a 1 km grid of destinations, and the page uses the nearest point (`public/lib/commute-at.js`). Home is `?from=lat,lng&fn=Name`. Other arrival times (`?when=7|8|10|sat`) read `commute-vic-<slot>.json` and `commute-at-<slot>/`, built with `SLOT=<slot>`. Car and bike (`?by=car|bike`) read `commute-vic-<mode>.json` and `commute-at-<mode>/`, built by `scripts/commute-road.mjs` against a local OSRM server (`scripts/osrm-build.sh`). /me/ (`scripts/me-page.mjs`, `public/me.js`) uses the home saved on the device. Its holidays come from `content/travel/holidays.json` (add each year's dates there, with the Grand Final Friday once announced), and its on-time figures from `punctuality-vic.json`, which `scripts/punctuality.mjs` adds a sample to every update run. Addresses are looked up with OpenStreetMap Nominatim only when the reader presses Search; the same goes for the suburb transport card's "How far is your place from the station?" box.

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

## Reusing the data and copyright

Each figure keeps its source's licence; the `/sources` page lists every source with its licence and terms, and `docs/data-sources.md` has the technical details. Most are CC BY 4.0: credit the original source when you reuse them. Map tiles and places are © OpenStreetMap contributors; photos come from Wikimedia Commons under their own open licences, credited on each page. Sources whose terms do not allow reuse (most news outlets and council websites) are linked, not copied: council news shows the headline and a link only.

The site's own text, design and code are © SettleMap Victoria. `robots.txt` lets search engines in (and AI search that links back) but turns away crawlers that collect pages for AI training (GPTBot, ClaudeBot, Google-Extended, CCBot and others, listed in `scripts/build.mjs`); `llms.txt` gives AI assistants a plain summary of the site with links to its sources.
