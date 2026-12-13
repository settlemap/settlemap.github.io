# VIC 1.0 checklist

Everything the owner has asked for on the map and suburb pages, plus our own additions, with status.
Front end = design session, data = data session. Rule for every row: official or openly licensed
source, dated, no scraping, no copied ratings, no invented dates or numbers.

## Asked for

| Item | Front end | Data | Notes |
|---|---|---|---|
| Year timeline (drag to a year) | done | - | lib/timeline.js; crashes, crime, rent, census, fires, climate, ED times, enrolments |
| Crime history | done | done | totals only; past rates would need past population |
| Crime by type history | done | done (4da07d5) | byType[i].history |
| Rent history, by home type | done | done | Homes Victoria quarterly, shown per year |
| Census 2016 vs 2021 | done | done | 2478 of 2617 suburbs match |
| Sale prices | ready | licence check | Valuer-General Victoria |
| Bushfire history | done | done (418e2c1) | DEECA fire history, 5 km; bushfires only, fires ≥100 ha always kept |
| Extreme weather days | ready | next session | Open-Meteo ERA5, CC BY 4.0 |
| Live warnings near the suburb | todo | won't do for 1.0 | we have no VicEmergency feed (incidents.json is police news) |
| Pollen / thunderstorm asthma | ready | next session (card text from health.vic pages) | no suburb-level data exists: season card + official links |
| Who lives here tags | done | done (_baseline.json, 5a705f7) | rule shown on each tag |
| Council, MPs, party | ready | licence check | bins and events as links to the council's own pages |
| Nearby shops, parks, libraries, pools, police, hospitals | ready | next session (FOI checked, works) | Vicmap Features of Interest |
| Food and things to do | ready | later | OpenStreetMap via a Geofabrik extract (public Overpass rules out bulk use); review links, never copied ratings |
| Public transport stops and lines | todo | next session | PTV GTFS |
| Schools within 3 km, enrolments | ready | next session (enrolments only if CC BY on data.vic) | DE Victoria; not ACARA |
| Other EDs, urgent care centres, ED history | ready | next session (urgent care: licence check) | AIHW, health.vic |
| Local facts (e.g. market days) | ready | fact tips only; 'local' tips need the owner's input | official pages only |
| Photos and landmark slideshow | done | photo run | own low-poly art when no licensed photo |
| Residents' questions and comments | UI done | store later | results only after 10 answers |
| Travel mode on the VIC map | done | - | month line |
| Seasonal highlights per place | done | done (c711b37, place.see) | from highlights.json |
| Events and festivals | done | partly (dfa361f): 5 in; 11 wait for an official page that loads | months only + official "check dates" link |
| Landmarks and attractions | done (landmarks; attractions ready) | partly: 4 landmarks in; attractions per region next | e.g. Puffing Billy, Yarra Valley Chocolaterie, Rochford |
| Renter rules (what you must be told) | done | - | Victorian law summary already on the map |
| Distance to the CBD | done | - | straight line, our own geometry |

## Our own ideas, not yet started

- Public transport time to the CBD at 8am (from GTFS, once transport lands).
- Air quality: the nearest EPA AirWatch station, as a link (live data only if the licence allows).
- Tree canopy and green space share (Vicmap / Plan Melbourne urban forest data, if CC BY).
- Main road and rail noise: already partly covered by the planning overlays; add a "next to a highway or rail line" fact from Vicmap Transport.
- "What changed since 2016" summary line at the top of the people section.

## Won't do

- Google, Yelp or other ratings copied onto our pages.
- School results (ACARA licence).
- BOM data that needs a commercial licence.
- Exact event dates we haven't read on the organiser's own page.
