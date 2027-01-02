# Data sources and how often we read them

Every hosted run (GitHub Actions, on each push or by hand) calls only what is due. Intervals are set in `JOBS` in `scripts/update.mjs`; change them there and here together. Calls per day assume the hosted site only: a local `npm start` fetches nothing unless `REFRESH=1` is set.

| Script | Source | Key | Interval | Calls a day | Limit / notes |
|---|---|---|---|---|---|
| `fetch.mjs` | Police RSS (QLD, TAS, NT), emergency feeds (NSW RFS, QFD) | none | 15 min | ~480 (5 feeds × 96) | Public feeds, no published limit. Places come from the ABS localities list (`localities.json`), no geocoding service. TAS and NT police items are marked `verbatim` (their terms allow copying but not changing), so they are never translated. |
| `media.mjs` | No news outlet feeds: none of the outlets' terms allowed headlines on a public site, and YouTube's robots.txt disallows channel feeds (checked Dec 2026, reasons in `scripts/media-feeds.mjs`) | none | 30 min | 0 | A feed is added only with a licence or written permission. A removed feed's stories leave `media.json` and the incident archive (`scripts/lib/outlets.mjs`). |
| `media.mjs` | ACSC (ASD's Australian Cyber Security Centre) alerts RSS, `https://www.cyber.gov.au/rss/alerts` | none | 60 min (`every: 60` in `media-feeds.mjs`) | 24 | CC BY 4.0. Shown in News under Cyber, national (no map position), not archived as incidents. |
| `media.mjs` | FSANZ food recalls RSS, `https://www.foodstandards.gov.au/food-recalls-rss.xml` | none | 180 min (`every: 180`) | 8 | CC BY 4.0. Shown in News under Food recalls and on the Today tab, national. |
| `firedanger.mjs` | NSW RFS fire danger ratings and Total Fire Bans, `https://www.rfs.nsw.gov.au/feeds/fdrToban.xml` | none | 2 h | 12 | CC BY (data.nsw `fire-danger-ratings-and-total-fire-ban-feed`). Today and tomorrow for 21 districts. |
| `toilets.mjs` | data.gov.au `national-public-toilet-map`: package_show finds the current monthly CSV export | none | 30 days | 2 | CC BY 3.0 AU (Department of Health, Disability and Ageing). Written as one file per state plus counts in toilets.json. |
| `eatsafe.mjs` | Brisbane City Council Opendatasoft export `food-safety-permits` (`data.brisbane.qld.gov.au`) | none | 7 days | 1 | CC BY 4.0 (in the dataset metadata). Only 3–5 star ratings are published, at the business's choice; unrated rows are dropped. |
| `hospitals.mjs` | AIHW MyHospitals API (`myhospitalsapi.aihw.gov.au/api/v1`): hospitals plus measures MYH0005 (left ED within 4 hours) and MYH0036 (median time in ED), newest all-patients year | none | 30 days | ~10 | CC BY 4.0 (aihw.gov.au/copyright). The unit list also returns Local Hospital Networks; only type H is kept. State codes come in mixed case. |
| `rents.mjs` | Rental bond medians: NSW DCJ rent tables (by postcode, mapped with the ABS 2021 locality-to-postcode correspondence in `content/nsw-postcodes.json`), Homes Victoria moving annual rents by suburb, SA private rent report by suburb | none | 7 days | 3–4 downloads | CC BY 4.0 (DCJ site licence, DataVic, data.sa). dffh.vic.gov.au drops user agents with a web address, so this script sends the plain one. Victorian rows keep their report area (Geelong, Ballarat, Inner Melbourne…): a bracketed suburb name ("Newtown (Greater Geelong)") takes the plain-named row only when the bracket names that area. |
| `zones.mjs` | Public school zones: NSW intake zones, VIC zones 2027, QLD catchments 2026, SA zones 2025 (data.nsw, DataVic, data.qld, data.sa CKAN) | none | 30 days | 7 downloads | CC BY 4.0. Writes `zones.json` (zones covering each suburb centre) and `zones-<ST>.json`; the build splits outlines into `zones/<i>.json`. Needs `unzip`. |
| `transport.mjs` | PTV GTFS Schedule (discover.data.vic.gov.au `gtfs-schedule`, about 300 MB): train, tram and bus stops, the lines and routes at each stop, the 8 am train to Flinders Street, and for each route where it runs, its first and last service and how often it runs (weekday 7–9 am, 10 am–3 pm, 7–10 pm, and Saturday and Sunday; each route and station keeps the busiest Tuesday, Saturday and Sunday of the four weeks from the first plain Tuesday, because planned works arrive as short-lived services rather than calendar exceptions), plus which tram stops have a level platform (`wheelchair_boarding` 1) | none | monthly | 2 | CC BY 4.0. Routes split over several route_ids are merged by number and name. Suburb pages list every tram and bus stop inside the suburb or within 1 km of its centre; a train line's times are taken at a station inside the suburb, else where it runs most often. Set `GTFS_ZIP` to reuse a download. |
| `commute-to.mjs` | the same PTV GTFS Schedule (`GTFS_ZIP`): one weekday from 5:00 to 9:00, every train, tram and bus trip, with walks of up to 300 m between stops | none | monthly | 0 (local file) | Writes `commute-vic.json`: door-to-door minutes from each suburb centre to the places in `content/commute-destinations.json`, arriving by 9:00. Melbourne Airport is left out because SkyBus is not in the feed. |
| `commute-to.mjs` (any place) | the same scan to points on a 1 km grid over Melbourne and Geelong (3,697 points with a stop within 1 km), written to `content/derived/commute-at/` (index plus one small file per point, ~17 MB). A reader's address or map pick uses the nearest point, at most ~0.7 km away. `SLOT=7|8|10|sat` repeats both for arrival at 7, 8 or 10 on the same Tuesday, or 9 on a plain Saturday (`commute-vic-<slot>.json`, `commute-at-<slot>/`, ~15 MB each). | monthly, laptop |
| `commute-road.mjs` (car, bike) | OpenStreetMap road network (Geofabrik Victoria extract, `data/victoria.osm.pbf`), clipped to greater Melbourne and Geelong and routed by a local OSRM server (`scripts/osrm-build.sh`, car and bicycle profiles). Driving and cycling minutes from every suburb centre to the common destinations (`commute-vic-car.json`, `commute-vic-bike.json`) and to every grid point (`commute-at-car/`, `commute-at-bike/`, flat `[subIndex, minutes]`). Car times assume clear roads: OSRM has no traffic. | monthly at most, laptop |
| `cool-places.mjs` | OpenStreetMap (same extract) through osmium: public libraries, swimming centres and water parks with a name, not private, no street book boxes or swim schools. Writes `cool-vic.json` `[kind, name, lat, lng]`; /me/ lists the nearest on a hot week. ODbL. | monthly at most, laptop |
| browser: address search | OpenStreetMap Nominatim `/search`, and `/reverse` to name a spot tapped on the map (ODbL, free, no key; answers in English, as on street signs). Called only when the reader presses Search or taps a spot on the commute map, the compare page or a suburb page's commute card: one request per press, no autocomplete, as its usage policy asks. Credit shown under the results. | on demand |
| browser (suburb page map) | Vicmap Planning WMS GetFeatureInfo (`opendata.maps.vic.gov.au/geoserver/wms`) for `plan_overlay`, `plan_zone` and `bushfire_prone_area` at a point the reader taps | none | on tap | 3 per tap | CC BY 4.0. Same service as the map layers; it allows browser requests (CORS `*`). |
| `incidents.mjs` | reads `news.json` + `media.json` | — | 30 min | 0 | Local only. |
| `roads.mjs` | Transport for NSW GTFS-realtime alerts (trains, buses, light rail, ferries, Metro) | `TFNSW_KEY` | 15 min | 96 | Off until a key is set. Free key: register at opendata.transport.nsw.gov.au, add an application. |
| `roads.mjs` | Transport Victoria GTFS-realtime service alerts (metro trains and trams; there is no bus alerts feed), `api.opendata.transport.vic.gov.au/opendata/public-transport/gtfs/realtime/v1/{metro,tram}/service-alerts` | `TRANSPORT_VIC_KEY` (header `KeyID`) | 15 min | 192 (2 feeds) | CC BY 4.0. Free key from the Transport Victoria Open Data Portal (My Account → Profile → API Tokens); limit about 24 calls a minute. |
| `roads.mjs` | VicTraffic unplanned road disruptions v3 (closures, crashes, hazards on state and council roads), `api.opendata.transport.vic.gov.au/api/opendata/roads/disruptions/unplanned/v3`, paged 500 at a time | `TRANSPORT_VIC_KEY` (header `KeyID`) | 15 min | about 96 (1 page) | CC BY 4.0, 20 calls a minute. Times come in Melbourne local time with no zone; `melbIso` adds the offset. Cleared events are left out. Flooding, Hazard, Landslip, Fire and Emergency Incident items are also added to `road-history-vic.json` (first and last seen, 400 days kept; lib `public/lib/road-history.js`), which the suburb pages count within 5 km. |
| `punctuality.mjs` | Transport Victoria GTFS-realtime trip updates, `.../gtfs/realtime/v1/{metro,tram}/trip-updates`. Each run counts the trains and trams running at that moment and how many are late (train 5 min, tram 6 min, PTV's measure); trips that haven't left their first stop are skipped, as they carry a delay of 0. Train lines get their names from `rid` in `transport-vic.json` (route id to line, from the static timetable). Writes `punctuality-vic.json`: 28 days of samples per line, split into weekday peaks (7–9, 16–19) and the rest, and a `lines` summary /me/ shows once a line has 7 days | `TRANSPORT_VIC_KEY` (header `KeyID`) | 15 min | 192 (2 a run) | CC BY 4.0. Only fills while the workflow runs often: with no timer (beta) it gets one sample per push. |
| `firedanger-vic.mjs` | CFA Total Fire Ban and Fire Danger Rating forecast RSS, `www.cfa.vic.gov.au/cfa/rssfeed/tfbfdrforecast_rss.xml` (all nine districts, today and the next days) | none | 60 min | 24 | CC BY 4.0 (DataVic). CFA asks that its text isn't edited: ratings are kept as published, the Chinese page adds a translation beside them. Writes `firedanger-vic.json` `{ updated, days: [{ date, tfb: { CENTRAL: false }, fdr: { CENTRAL: 'MODERATE' } }] }`. /me/ finds the home's district with Vicmap `cfa_tfb_district` (WMS GetFeatureInfo, once per home, kept on the device). |
| `air-epa.mjs` | EPA Victoria Environment Monitoring API, `gateway.api.epa.vic.gov.au/environmentMonitoring/v1/sites/parameters?environmentalSegment=air` | `EPA_VIC_KEY` (free: sign up at portal.api.epa.vic.gov.au, subscribe to the product `environment-monitoring`, key under Profile) | 60 min | 24 | CC BY 4.0. Rate limit 5 a second. Keeps each site's latest PM2.5 1-hour and 24-hour averages and EPA's health advice. Skipped without a key. The API also takes `environmentalSegment=water`, not used yet. |
| `air-epa.mjs` (history) | Same readings, kept as `air-history-vic.json`: each site's last 24-hour PM2.5 average of each Melbourne day | — | with air-epa | 0 | Our own record (EPA keeps no past). A day counts if its average ends at 8 pm or later; over = above 25 µg/m³ (Environment Reference Standard, 1 day). |
| `fuel-vic.mjs` | Fair Fuel Open Data API (Servo Saver, Service Victoria), `api.fuel.service.vic.gov.au/open-data/v1` `/fuel/prices` and `/fuel/reference-data/brands` | `FUEL_VIC_KEY` (free, approved by email after applying to Service Victoria; sent as `x-consumer-id`) | every 6 hours | 2 (limit 10 a minute) | CC BY 4.0 with terms: show "© State of Victoria accessed via the Victorian Government Service Victoria Platform" wherever prices appear, show prices unchanged, link the terms, no government logos or hint of endorsement. The feed is about 24 hours old. |
| `liquor-vic.mjs` | Liquor Control Victoria current licences by location (data.vic CKAN `victorian-liquor-licences-by-location`, newest xlsx, ~5 MB) | none | 7 d | <1 | CC BY 4.0, © State Government of Victoria. Monthly list; header row found by name (letterhead above). Counts per suburb name, and per name+postcode for suburbs that share a name. No licensee names kept. |
| `pokies-vic.mjs` | VGCCC EGM density and expenditure by LGA (link read from the gambling data page, `Density-Release-*.xlsx`) | none | 7 d | <1 | CC BY 4.0, © State Government of Victoria. Newest "Detail Data" sheet; state loss per adult = total loss / total adults in the same table. |
| `council-open.mjs` | Homes Victoria quarterly median rents and affordable lettings by LGA (xlsx via CKAN), EPA local government waste data (xlsx via CKAN), City of Casey dog-friendly spaces, libraries and kindergartens, City of Ballarat dog off-leash areas, playgrounds and early learning centres (Opendatasoft exports) | none | 1 d | 12 | CC BY 4.0 / CC BY 3.0 AU. Writes rents-lga-vic.json, waste-vic.json, places-council.json; a failed part keeps its old file. |
| `news-council.mjs` | City of Greater Bendigo news RSS | none | 1 h | 1 | Headline, date and link only; no story text. Keeps every headline seen (300 per council) as our own record. |
| (build) `council-feed.mjs`, `records-page.mjs` | Built from disruptions-vic.json, news-council.json and our records | none | each build | 0 | One RSS feed per council at /vic/council/<slug>/feed.xml; /vic/records/ lists our own records and charts them once they hold 7 days. |
| `bins-casey.mjs` | City of Casey waste collection areas, Opendatasoft export | none | 1 d | 1 | CC BY 3.0 AU. 29 suburbs. |
| (browser) `council.js` | City of Ballarat waste collection days, Opendatasoft records API, called from the visitor's browser | none | live | per search | CC BY 3.0. No job. |
| `psr-vic.mjs` | EPA Priority Sites Register points, Vicmap open WFS `open-data-platform:psr_point` | none | 1 d | 1 | CC BY 4.0. ~141 sites. |
| `beaches-vic.mjs` | EPA Victoria Beach Report enterococci data, `apps.epa.vic.gov.au/datavic/Data_Vic/BeachReport/Beach_Report_enterococci_data.xlsx` (~400 KB) | none | 6 h | 4 | CC BY 4.0, © State Government of Victoria. EPA adds samples about weekly, Sep–May. Lab results, not the daily forecast (EPA has no forecast feed). Rated against the Environment Reference Standard: single sample ≤ 500, two in a row ≤ 200 per 100 mL. |
| `roads.mjs` | TransLink SEQ, Adelaide Metro (GTFS-realtime alerts) | none | 15 min | ~190 | Open feeds. |
| `roads.mjs` | Main Roads WA WebEOC (ArcGIS FeatureServer `WebEocFeatureLayerViewPRD`, layers 1 incidents and 4 closures); SA DIT Outback Road Warnings (`maps.sa.gov.au/.../FNRR2/MapServer/0`) | none | 15 min | ~290 (WA 2 + SA 1 a run) | CC BY 4.0 / CC BY. WA times are Perth time strings; the SA layer has no times and keeps only closed (status 5) and 4WD-only (3–4) sections, "open with warnings" is left out. Parsing in `scripts/lib/road-feeds.mjs`. |
| `hotspots.mjs` | Digital Earth Australia hotspots | none | 30 min | 48 | Satellite passes are hours apart. |
| `quakes.mjs` | Geoscience Australia earthquakes WFS, `earthquakes:earthquakes_seven_days` (GeoJSON) | none | 30 min | 48 | CC BY 4.0. One request a run. Keeps quakes GA locates in Australia with magnitude ≥ 2.5 or felt reports. |
| `beaches.mjs` | Beachwatch NSW API, `https://api.beachwatch.nsw.gov.au/public/sites/geojson` (Swagger at `/swagger/`) | none | 3 hours | 8 | CC BY (DCCEEW NSW). One request a run. Forecast issued daily, samples weekly. |
| `air.mjs` | NSW, QLD, ACT air quality | none | 60 min | ~100 | Hourly averages. |
| `health.mjs` | the status lists in `news.json`, `media.json`, `roads.json`, `air.json` | none | every run | 0 | Keeps `health.json`: when each source last worked and since when it has failed. A source failing for 14 days or more is listed on the Sources page and in the update log, to be fixed or removed. |
| `translate.mjs` | Translation provider (see below) | one of the keys | 30 min | only new titles | `TRANSLATE_BUDGET` caps characters a run. |
| `stats.mjs`, `areas.mjs` | State crime statistics, ABS boundaries | none | daily | a few | Published quarterly. Places under 300 residents get no rate and are not ranked; their recorded counts are still shown. |
| `places.mjs` | OpenStreetMap Overpass (police stations) | none | weekly | 1 | |
| `localities.mjs` | ABS ASGS 2021 Suburbs and Localities (SAL), ArcGIS REST `geo.abs.gov.au/arcgis/rest/services/ASGS2021/SAL/MapServer/0` | none | 30 days | 8 a run (~0.3 a day) | CC BY 4.0. Pages of 2,000, simplified shapes, only a centre kept. |
| `census.mjs` | ABS Data API (`data.api.abs.gov.au`): Census 2021 tables G02, G13, G37 and SEIFA 2021 by Suburbs and Localities | none | 90 days | 6 a run | CC BY 4.0. Fixed until the 2026 Census suburb tables (mid-2027). Writes `census.json`, keyed by lower-case suburb name and state. A bracket that only names the state is dropped ("Kew (Vic.)" → kew); one naming the area is kept ("Ascot (Ballarat - Vic.)" → ascot (ballarat)), so same-named places stay apart, matching the suburb pages. `census-history.mjs` (Census 2016) keys the same way. |
| `crashes.mjs`, `schools.mjs`, `cameras.mjs` | State open data | none | weekly | a few | Published yearly. ICSEA is not kept: it is ACARA's and not under the state data's licence. |
| `travel-climate.mjs` (by hand) | Open-Meteo historical weather API (ERA5), `archive-api.open-meteo.com/v1/archive` | none | once per new travel destination | 0 | CC BY 4.0, non-commercial free tier: 600 calls a minute, 5,000 an hour, 10,000 a day, where every 2 weeks of data counts as a call (7 years ≈ 180). The script waits 25 s between places; `LIMIT=n` stops after n places. Writes `content/travel/climate.json`. |
| `public/travel.js` (in the visitor's browser) | Open-Meteo forecast, air-quality (CAMS) and marine APIs | none | when a travel page is opened, kept 1 hour in `localStorage` | 0 from our side | 3 small requests per visitor per hour at most (2 inland). Limits apply per visitor, so they don't add up across visitors. |
| `public/app.js` "Good this weekend" (in the visitor's browser) | Open-Meteo forecast API, `api.open-meteo.com/v1/forecast` with every listed destination's coordinates in one request | none | when the travel list for the current month is shown, kept 1 hour in `localStorage` (`tv-wkd`) | 0 from our side | 1 request per visitor per hour at most; Open-Meteo counts a multi-location request as one call per location (8 Victorian destinations, so about 8). Limits apply per visitor. CC BY 4.0, credited under the list. |
| `public/lib/me-wx.js` (/me/ and the home page card, in the visitor's browser) | Open-Meteo forecast API (`api.open-meteo.com/v1/forecast`, 7 days) and air-quality API (`air-quality-api.open-meteo.com/v1/air-quality`, hourly PM2.5, 5 days) at the home saved on the device | none | when /me/ or the home page opens with a home saved, kept 1 hour in `localStorage` (`me-wx:`, `me-air:`) | 0 from our side | 2 requests per visitor per hour at most. CC BY 4.0, credited on the page. A day counts as poor air when its average PM2.5 is over 25 µg/m³, the national 24-hour standard. The home's coordinates go to Open-Meteo rounded to 0.01° (about 1 km). |

## Sources we removed (Dec 2026)

Every source must work and its terms must clearly allow automated reading and showing on a public site. These were taken out because that wasn't clear:

- News outlets (ABC, SBS, Nine, Seven West, ACM, News Corp and smaller ones) and YouTube channel feeds: terms or robots.txt don't allow it. Reasons per outlet in `scripts/media-feeds.mjs`.
- BoM weather and flood warnings: the anonymous FTP products are for personal use; redistribution needs a registered service.
- VicEmergency, Emergency WA, TasALERT, ACT ESA live feeds: no clear licence for republishing.
- QPWS park alerts: licence couldn't be confirmed. Travel pages link to each state's park alerts page instead (`content/travel/parkpages.json`).
- QLDTraffic: the shared key from its docs is over quota most runs, and drivers get the same closures in Google Maps and Waze, so we didn't ask for our own key.
- ICSEA (school index): ACARA's terms.
- Nominatim (OpenStreetMap geocoding): its policy doesn't suit regular bulk lookups. Places now come from the ABS localities list.

A source can come back with a licence or written permission.

## Quiet hours

Between 1am and 6am Sydney time (10pm/11pm to 3am/4am in Perth) `media.mjs`, `incidents.mjs` and `translate.mjs` wait four times their interval, and `roads.mjs` twice, except on Friday and Saturday nights. Emergencies, quakes, hotspots and air never slow down. Rule and tests: `scripts/lib/schedule.mjs`, `tests/schedule.test.mjs`.

## Keys (repository secrets)

Set in GitHub: Settings → Secrets and variables → Actions → Secrets. All optional; without them the site still builds.

| Secret | Used by | Free tier |
|---|---|---|
| `TFNSW_KEY` | `roads.mjs` | Free, Transport for NSW Open Data Hub. Comma-separate several. |
| `TRANSPORT_VIC_KEY` | `roads.mjs` | Free, Transport Victoria Open Data Portal. Comma-separate several. |
| `AZURE_TRANSLATOR_KEY`, `AZURE_TRANSLATOR_REGION` | `translate.mjs` | 2M characters a month (F0). First choice. |
| `DEEPL_KEY` | `translate.mjs` | 500k characters a month. |
| `GOOGLE_TRANSLATE_KEY` | `translate.mjs` | 500k characters a month. |
| `MYMEMORY_EMAIL` | `translate.mjs` | Without any key MyMemory is used: ~5k characters a day, ~50k with an email. |
| `TFNSW_KEY`, `VIC_KEY` | not wired yet | Free; would add NSW and VIC live traffic. |

## When a source fails

- `fetch.mjs` and `media.mjs` exit without writing when every feed fails (offline or blocked): the previous file stays.
- `roads.mjs` keeps a failed source's items from its last good run for up to 6 hours, marked `stale`, and records `last` (when it last worked). The sources page shows "not reachable" with that time.
- `quakes.mjs` and `beaches.mjs` exit without writing when their source fails, so the previous file stays. `fetch.mjs` only takes the still-current items from `quakes.json` (last 7 days) into the Live list.
- The fetch scripts check counts before writing (`scripts/lib/guard.mjs`): when a source returns far fewer items than it always has (for example fewer than 7,000 suburbs of crime figures), the script fails and the previous file stays.
- Once a day, `.github/workflows/health.yml` runs `scripts/freshness.mjs`: it reads each file on the live site and opens an issue labelled `data-health` when one is older than its limit (`scripts/lib/freshness.mjs`), and closes it when all are fresh again.
- `update.mjs` carries on past a failed script; the file downloaded from the live site at the start of the run stays in place.

## The 15-minute timer

Running since 2026-12-15. The GitHub token (`safemap-trigger`, Actions read and write on this repository only) expires on 2027-12-16: make a new one before then and run `npx wrangler secret put GH_TOKEN` again in `ops/trigger`.

`pages.yml` also has a `schedule:` every 15 minutes as a backup, but GitHub's own cron fired only once for the old repository and can run late or be skipped, so a Cloudflare Worker is the main timer: `ops/trigger/`. It runs at :07, :22, :37 and :52, skips if a run is already queued or running, and asks GitHub to run `pages.yml` (workflow_dispatch). It has no public URL.

Set up once:
1. GitHub → Settings → Developer settings → Fine-grained tokens → new token. Resource owner: settlemap. Only this repository. Permission: Actions → Read and write. Nothing else.
2. `cd ops/trigger && npx wrangler login && npx wrangler secret put GH_TOKEN` (paste the token), then `npx wrangler deploy`.
   A new Cloudflare account needs a workers.dev subdomain before cron triggers can be set (error 10063): open Workers & Pages in the dashboard once, then deploy again.
3. Check: Cloudflare dashboard → Workers → safemap-trigger → Logs, and new `workflow_dispatch` runs in the Actions tab.

Renew the token before it expires (the Worker logs `dispatch failed: HTTP 401` when it has).

## Disruptions and on-time counts

`disruptions-vic.mjs` (every 15 minutes, 2 requests) reads the metro and tram service alerts and writes `disruptions-vic.json`: each notice in PTV's words, its kind, lines, and on train lines the stretch it covers (`scripts/lib/disruption.mjs`: two station names in the headline first, then the stations PTV lists, else the whole line, never a guess). The stations in order and the track come from `lines-vic.json`, which `transport.mjs` builds from the GTFS metro feed with the rest of the timetable.

`punctuality.mjs` (every 15 minutes, 3 requests) samples trip updates for trains, trams and buses. It keeps a delay histogram per line per day and time band for 28 days and monthly totals for 24 months, capped at 5 MB, and writes the small summary `punctuality-lines-vic.json` that /ontime/ and My place read. On time uses PTV's limits (train under 5 minutes, tram and bus under 6). Bus delays over an hour are dropped as feed noise.

## Live trains and trams (ops/live)

A second Cloudflare Worker, `safemap-live`, answers `GET /transit` for the pages: how late each train line and tram route is running now and the alerts on now, from Transport Victoria's GTFS Realtime trip updates and service alerts (CC BY 4.0). The key is the Worker secret `TRANSPORT_VIC_KEY`, never in the page. Answers are cached 60 seconds per Cloudflare location, so Transport Victoria sees at most 4 requests a minute from each, under its 20–24 a minute. Only the site's origin (and localhost) may read it from a browser. Train lines are named with `ops/live/rid.json`, which `transport.mjs` rewrites; deploy the Worker again after a timetable change adds a line.

Set up once: `cd ops/live && npx wrangler secret put TRANSPORT_VIC_KEY && npx wrangler deploy`, then put its address in `LIVE` (`public/lib/live-transit.js`) and in the pages' `connect-src` (`public/index.html`, `public/suburb/template.html`, `scripts/travel.mjs`). Locally: put `TRANSPORT_VIC_KEY=…` in `ops/live/.dev.vars` (gitignored) and run `npx wrangler dev --port 8799`; `server.mjs` lets pages reach it. With `LIVE` empty or the Worker down, pages show the timetable and 15-minute data only.

## File shapes for the hazard sources

Earthquakes and weather warnings are Live items: `quakes.mjs` and `warnings.mjs` write their own files, and `fetch.mjs` adds the current ones to `live` in `news.json` (with a `status` entry `{ name, live: true, ok, count, updated }`), so the Live tab shows them as it shows the state emergency feeds.

`data/quakes.json` `{ updated, status, items }`, each item:

```json
{ "state": "WA", "source": "Geoscience Australia", "title": "Magnitude 2.8 earthquake – 24 km N of Coolgardie, WA",
  "kind": "Earthquake", "level": "advice", "status": "", "place": "Coolgardie", "at": [-30.7373, 121.207],
  "date": "2026-12-07T23:58:21.842Z", "link": "https://earthquakes.ga.gov.au/event/ga2026yfvkke", "mag": 2.8, "depth": 4, "felt": 72 }
```

`level` by magnitude (no agency issues earthquake warning levels; this only sorts them among other live items): below 5 `advice`, 5 to 5.9 `watch`, 6 and over `emergency`. `depth` in km, `felt` = felt reports.

`data/beaches.json` (not shown on the site yet) `{ updated, source, link, items }`, each item:

```json
{ "name": "One Mile Beach", "at": [-32.7793, 152.1165], "forecast": "Unlikely", "grade": "Good", "date": "2026-12-05T00:00:00.000Z" }
```

- `forecast`: today's pollution forecast, `Unlikely` | `Possible` | `Likely`, or `null` where the site has none ("Forecast not available").
- `grade`: the latest Beachwatch result from water samples, `Good` | `Fair` | `Poor` | `Bad`, or `null`.
- `date`: when that sample was taken. The forecast is as of the file's `updated`.

`data/localities.json` (for the place search) `{ updated, source, fields: ["name","state","lat","lon"], items: [["Chermside","QLD",-27.385,153.0323], ...] }`: about 15,300 rows, sorted by name, ~600 KB (~200 KB gzipped). Look a name up case-insensitively on `name`; the same name in several states gives one row per state ("Richmond" NSW, SA, TAS, VIC). A bracket in a name means the name repeats within that state and names the council area: "Albion (Brisbane)", "Albion (Richmond)"; match on the part before " (" too. The point is inside the locality. Other Territories (Christmas Island, Norfolk Island, Jervis Bay) are left out.

`data/hotspots.json` points are `[lat, lon, powerMW, hoursAgo, state, seen]`: `hoursAgo` counts from `updated`, `seen` is the observation time in Unix seconds, so hours ago now = `(Date.now() / 1000 - seen) / 3600`.

Road and transit items in `roads.json` carry `until` (end of the active window, or a road event's planned end) when the feed gives one. `roads.mjs` leaves out alerts that are over (`scripts/lib/stale.mjs`): an ended window, and a cancelled trip whose title names its departure ("6:15pm route 741 ... cancelled") once that time is an hour past, in the state's time zone. A QLDTraffic event updated after its planned end is kept (it is still published as current). QLDTraffic also carries larger NSW Live Traffic events (council field "Nsw"); those are labelled NSW. A transit alert that started more than 120 days ago with no end is a permanent change and is left out. The Bureau's new website retired the old `/products/ID*.shtml` pages, so BoM items link to its warnings page. Items kept from a failed run go through the same check.

ACSC alerts are ordinary `media.json` items with `national: true`, `category: "cyber"`, `advisory: true` and `outlet: "Australian Cyber Security Centre"`.

## Wildlife (`scripts/wildlife.mjs`, by hand)

- **Records:** GBIF occurrence API (https://api.gbif.org/v1/occurrence/search). For each suburb centre, records within 3 km from 2021 to 2026, with facets by species and by month. Licence filter: CC0 1.0 and CC BY 4.0 only. Datasets: only those in the `DATASETS` list in `scripts/lib/wildlife.mjs`. The main ones are the Victorian Biodiversity Atlas (© State of Victoria, DEECA, CC BY 4.0), iNaturalist (only records licensed CC0 or CC BY), Museums Victoria and Reef Life Survey.
- **Left out:** eBird, whose own terms limit republishing; datasets licensed non-commercial only (Birda, Happywhale, eDNA); and species that IUCN lists as vulnerable, endangered or critically endangered, so no page points to where they live.
- **Names:** English from GBIF vernacular names; Chinese from Wikidata labels (P846 = GBIF taxon id), turned into Simplified characters with opencc-js.
- **Map:** the home map's Wildlife mode loads GBIF map API adhoc tiles (`/v2/map/occurrence/adhoc/`) in the reader's browser, with the same licence and dataset filters (`/wildlife/datasets.json`) and a polygon of Victoria and its coastal waters. GBIF computes each tile on request and caches it for 20 minutes; tiles start at zoom 7, because GBIF's coarser tiles come out in stripes. Credit: GBIF.org.
- **Months by species:** `scripts/wildlife-months.mjs` asks GBIF once per species on the site for its Victorian monthly counts (same filters, limited to Victoria with `gadmGid=AUS.10_1`), about 1,800 queries one at a time, cached in `data/wildlife-cache.json`. Output: `wildlife-months-vic.json`, which the build folds into `/wildlife/species.json`.
- **Sea-only species:** the same script asks GBIF's species profiles (`/v1/species/{key}/speciesProfiles`) for each species in the shells, crabs and sea life group, about 230 queries. A species marked marine and never terrestrial or freshwater is sea-only. The build drops its records from suburbs whose centre is more than 10 km from the coast (the Victorian outline south of 37.45°S in `public/states.geojson`), and drops its statewide months, because such records are upstream errors: for example, about 80,000 Victorian Biodiversity Atlas records of a tropical sea snail filed in alpine forest.
- **Photos and introductions:** `scripts/wildlife-media.mjs`. Wikidata (CC0) maps each GBIF species key (P846) to its image (P18) and its English and Chinese Wikipedia articles. Commons gives each image's licence, author and a 480 px thumbnail; only public domain, CC0, CC BY and CC BY-SA images are used (`okLicence` in `scripts/lib/wildlife.mjs`), never NC or ND. Wikipedia gives the first two sentences of each article (CC BY-SA 4.0; Chinese shown in Simplified). Every photo shows its author, licence (linked) and Commons page; every introduction links its article and the licence. Thumbnails load from upload.wikimedia.org. About 180 requests the first time, cached in `data/wildlife-cache.json`. The build writes one small file per species, `/wildlife/sp/<key>.json`, read only when an animal is opened.
- **Months around a suburb:** when a reader opens an animal on a suburb page, their browser asks GBIF once for that species within 3 km of the centre, faceted by month, with the same filters. Kept for the visit in sessionStorage.
- **Refresh:** a few times a year. Delete `data/wildlife-cache.json` (or run with `FRESH=1`) and run `node scripts/wildlife.mjs`. That makes about 5,800 occurrence queries plus 2 per new species, one at a time with a 250 ms pause.

## Travel pages (`content/travel/`)

Hand-checked content, not a scheduled job. `scripts/travel.mjs` renders `/travel/` and `/travel/<place>/` (and `/zh/…`) at build time.

- `<place>.json`: name, intro, coordinates, photo credit, `coast` (adds sea temperature and waves), `hazards` (ids from `hazards.json`, or a place's own entries), optional `best` months with `bestWhy` when the best time isn't about mild weather (the snowfields).
- `holidays.json`: school and public holidays per state from each state's education department and public-holiday page (2026–2027; regional show days list the places they apply to in `only`). Update when a state publishes the next year.
- `hazards.json`: seasonal risks (stingers, cyclones, bushfire seasons, crocodiles, snow chains, heat), each with the official page it comes from. A few quote one season's dates (VIC and SA fire danger periods) and need a yearly check.
- `climate.json`: monthly averages from `travel-climate.mjs`, with the years used.
- `comments.json`: visitors' notes, added by hand after they arrive through the contact form.
- Photos: Wikimedia Commons, CC BY / BY-SA / CC0 / public domain only, credited on the page; files in `public/travel/img/` (1600 px and 800 px).


## The data archive

Each update run copies our own records (`dz-history-vic`, `air-history-vic`, `punctuality-vic`,
`punctuality-lines-vic`) into the `data-archive` branch once a day, and the government files we read once a month
(`scripts/lib/archive-plan.mjs` lists them). Those records exist nowhere else. If the live site ever loses one,
`update.mjs` carries on from the newest archived copy. The step never blocks publishing. What is in the branch:
`ops/archive-README.md`.
