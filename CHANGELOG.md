# Changelog

## Unreleased

- Fuel prices (/fuel/): petrol, diesel and LPG prices at every Victorian service station from the government's Servo Saver data, about 24 hours old. Filter by fuel, place, distance and brand; rank stations by price or distance, and brands by middle price; see them on a map. Suburb pages and My place list the cheapest stations nearby, and the home map has a Fuel view beside Suburbs, Where to go and Wildlife: every station with its price, with the stations in view ranked beside it and a brand filter. Searching a suburb there goes to its stations. Pointing at a station, in the list or on the map, lights both and joins them with a line; suburbs and wildlife spots do the same. The three cheapest stations shown get gold, silver and bronze medals in the list and on their map tags. Once our daily record is long enough, the trend shows how the middle price moved against a week and a month ago, over 1, 3 or 12 months. Close up, each price tag names the brand. Stations the data has no price for (such as Costco on some days) are still listed as having no price, with their last price and its date for a week.
- Suburb pages: the six topics are now a white card of labelled buttons on the first screen. Picking one scrolls to it, a slim bar stays at the top while reading, and each topic ends with a button to the next.
- The header no longer runs off the screen on small laptops and tablets: under 1240px the tools move to the bottom bar, as on phones. The bar is readable in the dark theme, and no longer covers the suburb page tabs or the map key.
- Fixed: about 370 suburb pages had lost their header photo after the move to settlemap.github.io. A saved copy of the Commons photo list now fills the gaps.
- Universities: the search box finds the six universities with commute times; picking one, or "To a university" on the home map, colours every suburb by the weekday public transport trip there.
- Suburb pages are split into six tabs (Overview, Safety, Living, Schools and transport, Around, Residents say) shown on the hero photo and kept at the top while reading; the side list is gone so content uses the full width. Links to a section (from the map or within the page) open its tab.
- Picking a government school in the search box draws its 2027 school zone on the map.
- Home map: colour suburbs by house price, unit price, rent, trip to the city, distance to a station or ED, ED wait, income, green space, main roads, age or renters, not only crime. The list, legend and hover label follow the choice; the hover label also shows price, rent and trip.
- The search box finds every Victorian school and emergency department: the map flies there with its type, students and a link to its page.
- My place lists every tram and bus route within walking distance of the home (up to three and four), not only the nearest; loop routes say which way they go.
- Where to go: the Melbourne landmarks and all places sections are always open, each under its own heading.
- Updates and notes no longer show dates.

- Suburb wildlife: each animal row has a small photo, the first ten show with a "show all" button, and an opened animal lays out photo beside its intro, months and links. Links from the home map land on the wildlife section with the chosen group or animal already open.

- Suburb and records pages: their search-engine data now names each source as a work with a licence link, so Google stops flagging missing descriptions and licences.
- Wildlife: switching language keeps the panel in the new language.
- Wildlife map: search for one animal (English or Chinese name). The map then shows only where it was recorded, and its card shows the months it is seen most across Victoria and the suburbs with the most records. A month row filters the map to one month, for all animals or the one picked; tapping a month in the card does the same. The link keeps the animal and month (`?sp=`, `?wm=`).
- Wildlife map on phones: the whole-state view now shows the hexagons too.
- Wildlife: each animal shows a photo and a two-sentence introduction where an openly licensed one exists (Wikimedia Commons and Wikipedia), with the author, licence and source under each.
- Wildlife map: the list of suburbs now follows the chosen group (most records of that group first) and month (most records that month first).
- Home: a card under Suburbs opens the A–Z list of every suburb.
- Suburb pages: the map's layer panel starts open.
- Wildlife data: records of sea-only animals far from the coast are left out. They are filing errors upstream, such as about 80,000 records of a tropical sea snail in alpine forest.
- Suburbs A–Z (/vic/): same header and look as the rest of the site, with a filter by name or postcode and letter jumps.
- Every content page sits closer under the header. The train and tram pages, on-time page and wildlife panels have shorter notes, with the method details in the folded section. The official-page links on Driving and Who to call are quieter.
- Suburb pages, Wildlife: search the list by name, and tap an animal to see which months it is seen around that suburb, with a link to its map.

## 1.2.0 (2026-12-17)

- The site moves to https://settlemap.github.io, matching its name. The old address keeps working and sends every link to the same page here.
- Wildlife: a third mode on the home map (/wildlife/), beside Suburbs and Where to go, shows where birds, mammals, reptiles, frogs, fish and sea life were recorded since 2021, by group. Each suburb page gets a Wildlife section: the animals seen within 3 km, in tabs by group, with the months that have the most records. Records come from GBIF (CC0 and CC BY only, no eBird); threatened species are not listed. Tap the map for the animals near that spot; the list beside it ranks the suburbs in view by kinds of animals.
- About has three pages: About, Updates and From the maker, in the same design.

## 1.1.0 (2026-12-17)

- Council pages: rent opens with the median and the affordable share as two figures; pokies, liquor and EPA as tiles with sources folded; the jump bar stays readable over the page; the crime share is a thin bar under its words.
- Trains and trams: a notice that names many tram routes shows three badges and "+n" instead of a run-on line of route names.
- Travel: places to see and eat span the full width under both columns; places without a photo are plain text cards; sources fold. A month is no longer called best if it averages three or more days of 35° or more.
- Hospital and school pages: sources fold. Suburb pages with no rent figures skip the empty rent section.
- New page /updates/: what changed in each version and notes from the person who makes the site; the newest note shows once on the home page, in a small card you can close.
- Suburb pages: health and council facts are separate tiles with their notes folded; the fire card no longer leaves a tall gap for quiet years; the map's layer card folds to one line on wide screens; on phones one finger scrolls past the map and two fingers move it; an empty "What's nearby" card is hidden.
- Travel pages: places to see and eat as photo cards (Wikimedia Commons, credited on each), eight per kind with the rest one tap away; monthly weather says it is a typical day and, where fetched, the hottest day on record and days of 35° or more.
- Smoother: pages fade into each other, links start loading when you point at them, and a few scroll handlers do less work.
- Compare and other plain pages: blocks have space between them again.
- Fixed: school details mixed up schools that share a number across government, Catholic and independent sectors (wrong address or enrolment); names like St Mary’s now show the apostrophe properly.
- Hospital and school pages: shorter banner; long “nearest hospital for” suburb lists fold.
- Driving page: Victoria first, readable header, rules in balanced columns. Help page centred.
- Simpler pages: sources and notes fold under a small “Sources and notes” toggle on every page; how-we-count sections on the on-time and disruptions pages fold too.
- My place: today as a row of tiles (weather, roads, trains, fire, coming up), cards in topic order and balanced columns, wider page, the map below; the weekend box folded into weather and transport; cool places fold away.
- Council pages: rents and bins first, the long collection-area table folds, poker machines and liquor move to the end.
- Suburb pages: each hazard check’s source moves into the folded note (still printed on the PDF).
- Home: with a home saved, the My place card (today’s weather there) comes first, as a daily app opens on your own place.
- Fixed: on phones the suburb name and postcode line sat under the top bar on suburb pages.
- Calendars: “Add to my calendar” for Victorian public and school holidays on My place, and a weekly bin-night reminder (7 pm the evening before) on Casey suburb and council pages.
- App: every page can now be installed to the home screen (not only the home page), with shortcuts to My place, disruptions, compare and the suburb list; My place offers “Add to home screen” once a home is saved.
- My place: “Today at home” counts road incidents within 5 km instead of warnings, which Victoria has no feed for.
- Compare: an empty page now offers a few common pairs to start from (Box Hill and Glen Waverley, Footscray and Brunswick, and so on), and the source line is readable on the background.
- Fixed: the map legend's labels ran together on phones; a suburb with one serious crash read "1 serious crashes"; the My place card promised warnings nearby, which Victoria has no feed for (it now says road incidents).
- Search and share text brought up to date: the tagline, suburb page titles, the A–Z page and the share image now say safety, rent, transport and schools, not only safety. The A–Z page lists its Chinese and English versions for search engines. llms.txt now names the real agencies and lists every part of the site: suburb and council pages, compare, the commute map, on-time counts, disruptions, school, hospital and places pages, driving rules, help for newcomers, corrections and our own records.
- Corrected: the suburb pages' "Right now" list, the My place page and the About page said they include Victorian emergency warnings. They don't (no warnings feed allows republishing); the text now says what is there: VicTraffic road incidents and police news.
- Road notices record: each run keeps VicTraffic's flooded roads, hazards such as fallen trees, landslips and fires near roads (`road-history-vic.json`, 400 days, archived with the other records). Suburb pages now say how many were posted within 5 km since the record began, so after a storm you can see which places had roads cut. Storm warnings themselves are still not shown: no Victorian warnings feed allows republishing.
- Small places without a suburb outline: the map's stop layers and the route list say "within 1 km" instead of "in or near the suburb". The neighbours table skips the year-on-year crime change for places too small to rank.
- Route names no longer carry PTV's dated notes such as "(until 14 November 2026)", which go stale once the date passes.
- Compare: no year-on-year crime change for places too small to rank (5 offences to 6 is not a 20% rise worth flagging). Chinese council heading no longer reads "所属 COUNCIL".
- Bin collection: councils' own wording is read into plain terms (Hepburn's "weekly until 08/04/2024 changed to fortnightly" now reads "fortnightly"; "4 weekly, 13 times per year" reads "every 4 weeks"), in Chinese too. The bin table no longer pushes three council pages sideways on a phone.
- English suburb pages say "1 line", "1 school", "1 answer" where there is only one, and small places' crime counts read correctly at 1.
- Fixed: Census figures were missing for places that share a name with another Victorian place (Bellfield in Banyule, the Ascots near Ballarat and Bendigo, about 130 places across Australia), because both copies were filed under one name and one was lost. They are now kept apart, as the suburb pages name them. The same fix gives these places their 2016 Census comparison, and Newtown near Geelong its rents.

- Fixed: about 1,500 small places said "Victoria publishes no crime rate" although the Crime Statistics Agency does publish their counts. They now show the offences recorded in the year, the year before and the ten-year bars; they are still not ranked, because a rate from a few hundred residents swings too much.
- Trains and trams: a one-night works notice reads "Tonight from 19:45 · until the last service · tonight only" instead of "each night … · tonight only".

- Chinese pages read more naturally: no stray spaces between sentences or before 的, data months in Chinese ("2026 年 6 月" not "Jun 2026", also on council and sources pages), "比一年前涨了 2%" in the right order, and road notices in Chinese ("道路危险 · 不影响通行").
- Neighbours table: the hazard column says what applies ("Bushfire prone", "Flood controls", "Neither") instead of "No · flood".
- School names filed as "operator | school" show the school's own name. Fire names filed in capitals are shown in title case.
- The map's spot check lists stops anywhere inside the suburb, not only near its centre.
- The note about the suburb's size appears once, not twice.

- Fixed: train times on suburb pages could come from a night of planned works (the Frankston line read "last train 20:20"). Each route and station now uses its busiest weekday, Saturday and Sunday out of four weeks of timetable.
- Fixed: a line's times were sometimes taken at a station it barely stops at (Richmond showed the Belgrave line from East Richmond, one train a day). They now come from a station inside the suburb, else where the line runs most often. Lines that no longer stop nearby on weekdays (Pakenham at Richmond, now through the Metro Tunnel) are left out.
- The ride to the city starts at the quickest station inside the suburb; suburbs that contain Flinders Street no longer show one.
- Rare routes say "only 2 trips 10 am–3 pm" instead of "every 150 min", and "at most 1 trip" instead of "under 2 an hour".
- City suburbs show their four most frequent train lines in the summary, with the rest in the route list.
- Route window: the stop list no longer quotes distances from the suburb centre. Route badges for unnumbered country routes no longer push the page sideways on a phone.

- robots.txt now turns away crawlers that collect pages for AI training (GPTBot, ClaudeBot, Google-Extended, CCBot and others). Search engines, and AI search that links back, can still read the site.
- Suburb transport card: names the train stations inside the suburb (or the nearest one), each line's peak, last train and Sunday service, and the busiest bus or tram with its Sunday service. It no longer quotes a walk "from the suburb centre"; instead you can type your address to see the walk to the nearest station and stop. The address goes from your browser to OpenStreetMap only.
- Suburb map: shows every tram and bus stop inside the suburb, not just those within 1 km of the centre.
- Suburb route list fits on a phone: the frequency sits under the route name.
- The map library is checked with a subresource integrity hash.

- Our own records (/vic/records/): what we save because no one else keeps it, since when, and where to download every day's copy; daily charts appear once a record holds a week.
- Each council has an RSS feed: PTV notices on the lines that serve it, and its own news where it publishes a feed.
- Compare: a council group (council rents, affordable leases, poker machine losses, rubbish per person, waste kept out of landfill).
- Council and suburb pages: the share of new leases a lower-income household could afford; kindergartens in Casey and early learning centres in Ballarat.
- Suburb map: layer counts now say what they are ("nearest 12", "34 within 1 km") instead of a bare number that read like a total.
- Residents' questions: a clear message when someone has reached the day's limit, instead of a network error.
- Council pages and suburb pages: council rents by home type (Homes Victoria), bin services, rubbish per person and the share recycled (EPA), dog areas, libraries and playgrounds for Casey and Ballarat, and City of Greater Bendigo's latest headlines. Suburb pages have a "Council services" card with the same figures.
- Council pages (/vic/council/): each council's suburbs side by side (people, crime, rent, house price, licences), pokies losses, EPA priority sites and bin days where the council publishes them (Casey by suburb, Ballarat by address). Suburb pages link to their council. The health card has a small map showing the suburb (where licences are counted), the 2 km circle and the numbered EPA sites.
- Trains and trams: tap any notice to see it on the map, including notices for a whole line (such as delays across the Hurstbridge line). The status board now has three groups, as TfL does: disrupted now, planned for later (with the start time and the stretch), and good service. Whole-line notices show PTV's reason up front; "until 11:59 pm" placeholders read "until further notice"; one-night works say "tonight only".
- Suburb pages: a row of short verdicts under the title (crime, rent, crashes, bushfire, flood, planning, getting around), and any PTV notice on the suburb's train lines in the transport card.
- My place opens with "Today at home": warnings within 5 km, the nearest line's notice, today's weather and fire danger.
- Compare: on a phone two suburbs fit side by side.
- Fixed: the site no longer asks for a speed camera file it does not publish.
- Warnings near you are ordered by level (emergency, watch and act, advice), and items older than 14 days drop off.
- Train frequency is counted at your station, with the peak beside it ("every 18 min · peak every 11").
- Suburb routes show their on-time share once a line has 7 days and 100 trips counted.
- Age, income and renting on suburb pages sit next to the Victorian average.
- Suburb pages have a risk checklist (bushfire, flood, landslip, erosion, aircraft noise, heritage) you can print or save as PDF.
- Planned works: "Add to calendar" downloads an .ics file; nightly works repeat each night until the last one. The page says when its data may be out of date.
- Fixed: the "Who lives here" card was hidden on suburb pages.
- Updates run only the jobs whose files are published, so each run is shorter.
- Trains and trams: hours without trains on each line over the last 30 days, from our own record of PTV's notices (the feed keeps no past), and an RSS feed of the notices. My place shows the last 7 days on the home lines.
- Trains and trams: tomorrow's morning peak (7 to 9:30 am) at the top, with the lines that have a notice then.
- Suburb pages near the bay: the nearest EPA beach's latest water samples against the swimming standard, with a link to today's forecast.
- Suburb pages: PM2.5 now at the nearest EPA air site against Victoria's 1-day standard, and a daily record of days over it.
- Suburb pages: "Health and the neighbourhood": liquor licences in the suburb, poker machine losses per adult in its council next to the state figure, and EPA priority sites (polluted land under notice) within 2 km.
- Our own records (hours without trains, PM2.5 days, punctuality) and monthly copies of the government data we read are kept in a data-archive branch, and restored from it if the live copy is ever lost.
- New page /corrections/: each time something on the site was wrong, what it said and what it says now.
- Suburb pages: the six residents' questions and an aircraft noise question (compared with the planning map) are open, with results shown once 10 residents have answered. The hazard checklist says who to tell when the official map doesn't match what you see: Airservices Australia for aircraft noise, the council for planning limits.

## 1.0.1 (2026-12-15)

- Trains and trams: works that run only at night (such as buses replacing trains from 7.45 pm to the last train) no longer show as "on now" during the day. They say when they start tonight and which night is the last, in amber on the map and the list.
- Trains and trams: a status strip at the top lists the lines with disruptions first, then every other line as running normally. Tap a line to see only its notices.
- My place: each nearby line shows its PTV notice in one line, with a link to its details. "Within 5 km" no longer lists old crashes and news (older than 14 days); warnings and road works that are still running stay.
- All times are shown in Melbourne time, whatever the device's time zone.
- Fixed: on wide screens the language switch no longer overlaps the header, and on phones and tablets the bottom bar no longer covers the end of the page. The Brisbane Eat Safe box is hidden on the Victorian site, where its data is not published.
- Behind the scenes: a daily check opens an issue when any live data file has stopped updating, and the update scripts refuse to replace a file when a source suddenly returns far fewer items than usual.

## 1.0.0 (2026-12-15)

First full release for Victoria; the Beta tag is gone.

- New page, Trains and trams: every disruption PTV has posted for metro trains and trams, on now or in the next 2 days. Each one says in plain words what changed (buses replace trains, delays, works), from which station to which, and until when, with a station diagram of the line and the stretch marked in red on one map. PTV's own notice is one tap away. Car park, lift and bike cage changes are folded into one list.
- New page, How on time: our own count of how often every metro train line, tram route and bus route runs on time, from Transport Victoria's live data every 15 minutes: overall, weekday mornings (7 to 9), weekday evenings (4 to 7) and weekends, how late 9 in 10 trips are at most, cancellations, and month by month. The page explains exactly how it is counted, uses PTV's own on-time limits so the two can be compared, and lets anyone download the numbers. Lines with too few trips counted say so instead of showing a figure.
- My place: each line's on-time tag now links to its row on How on time.
- Fixed: on suburb pages, the EN / 中文 switch and the nearby-suburbs list linked to pages that did not exist.
- Sources can be filtered by kind and searched; Sources and About use the full width of a wide screen. Grey and green text is darker everywhere so it reads easily. The About page says plainly what the site is for.
- Phones get a bottom bar for My place, Trains, Commute and Compare.

## 0.12.0-beta (2026-12-15)

- My place, trains and trams near home: what is happening right now, refreshed every minute: running on time, about how many minutes late, or services cancelled, and any disruption on that line (such as buses replacing trains) in PTV's words with a link. Comes from a small Cloudflare Worker that keeps the Transport Victoria key out of the page.
- One site name everywhere: SettleMap Victoria (维州安居地图).
- My place: "Fire danger" shows your fire district's rating for today and the next days in the official colours, and a red notice on Total Fire Ban days, from CFA's forecast. The weather box adds the nearest EPA Victoria air station's measured PM2.5 for the last hour with EPA's health advice, once an EPA key is set. Street book fridges and book swaps no longer count as libraries to cool down in.
- Trains, trams and buses now wear PTV's own line colours (Upfield yellow, each tram route its colour, buses orange), with black or white text, whichever reads better. My place shows each nearby line on one row, the way transit apps do: the coloured line tag, where it goes, one big number for how often it runs at the weekday morning peak, an on-time tag, and evenings, Sunday and the last service in small type underneath.
- My place: "Holidays coming up" lists Victorian public holidays in the next 60 days, with long weekends marked, and says when school holidays start or when school goes back. The weather box now also calls out strong gusts (70 km/h or more) and heavy rain (25 mm or more), and says these come from the forecast, not the Bureau's warnings. Trains and trams near home show how often they ran on time over the last 28 days, worked out from Transport Victoria's live data every 15 minutes, once a week of it has been collected.
- Victoria's live road closures, crashes and hazards (VicTraffic) and train and tram disruptions (Transport Victoria) now feed the road map, the suburb pages' "Happening nearby" and My place, with road events and statuses in Chinese too.
- Commute page: choose train, tram and bus, car, or bike. Driving and cycling times come from the OpenStreetMap road network routed with OSRM on our side (no outside service); car times assume clear roads and say so, since there is no free traffic data for Victoria's arterial roads. My place shows your trip all three ways.
- My place this week: a map around your home (5 km ring, warnings, stations, tram and bus stops, schools, nearest emergency department); "My block" for your exact address (public school zones, planning zone, flood and bushfire overlays, heritage, the nearest emergency department's wait); and on a hot week, the nearest libraries and pools to cool down.
- New "My place this week" page (/me/): add your home once (kept on this device) and see emergency warnings and news within 5 km with what is new since your last visit, the 7-day forecast with hot, wet, high-UV and poor-air days called out, this weekend's weather and how the nearby lines run on Saturday and Sunday, your saved commute, and the week's service on your nearest train line, tram and bus. The home page has a card for it that shows today's temperature, UV and air at your home.
- Suburb pages, public transport: each route now shows how often it runs across the week (weekday morning peak, daytime and evening, Saturday and Sunday with their hours). The summary adds the nearest train line's last weekday train and Sunday frequency, and how many tram stops nearby have a level platform (no step for wheelchairs and prams); tram stop popups say so too.
- Commute page rebuilt as one question: from your home to where you are going (an address, a tap on the map, or a common place), with one answer, the trip time and when to leave. Home is a green house on the map and the place a red flag, joined by a line, with your home suburb outlined. The "thinking of moving?" map and list sit below. Arrival time can be 7:00, 8:00, 9:00 or 10:00 on a weekday, or 9:00 on a Saturday.
- Detail pages (suburbs, travel destinations, attractions, restaurants, schools, emergency departments) open with a full-screen hero: the photo where there is one, otherwise the page's own mosaic, and a button down to the content. Suburb photos load at the size the screen needs.
- New page background: a low-poly mosaic coloured by the page's data (crime level, month verdict, place type, school sector, emergency wait). Shapes drift and colours shift as you scroll; seams are clear at the edges and faint behind the text. A test checks every colour for text contrast (WCAG AAA headings, AA notes) and for glare, in light and dark.
- Frosted-glass cards on every detail page, with solid cards for Reduce Transparency.
- Suburb pages: dark mode (with the theme button and a dark map), and the same top bar as the rest of the site.
- New compare page (/compare/): pick up to five Victorian suburbs and see them side by side. Each suburb gets a card with what it does best and worst among the group and where its crime rate sits in Victoria; the table marks the best and weakest value on each row, draws bars to compare them, and can hide rows where the suburbs are the same. The choice lives in the address, so a comparison can be shared. Suburb pages link to it.
- Suburb pages, public transport: every tram and bus stop within 1 km is on the map, and the card lists every train line, tram and bus route near the centre with where it goes, how often it runs on a weekday and its first and last service, most frequent first. Tap a route for its stops near here and to show only those on the map.
- New commute map (/commute/): choose where you need to get to and how long you will travel; every suburb you can reach by 9:00 on a weekday is coloured on the map and listed shortest first, with when to leave and which route to take. Door-to-door times come from the PTV timetable (trains, trams and buses together).
- Suburb pages: commute check (time to 16 common destinations, when to leave, which route), a "Happening nearby" list of warnings, road incidents and police news within 5 km, and "tap anywhere on the map" to check flood, bushfire, zoning and the nearest stops, school and emergency department at that exact spot.
- Compare page: remembers your suburbs, shows what is happening near each right now, adds a commute row with a destination picker, and saves the comparison as an image to share.
- Commute to any place: type an address or tap the map (commute map, compare page, and the suburb page's commute card). Times come from a 1 km grid of door-to-door trips over Melbourne and Geelong; the choice is remembered on every page.
- Commute map: hover a suburb in the list or on the map to light up its outline, see its name and time, and a line to the destination; the map zooms to the suburbs you can reach. A spot picked on the map (here and in the picker on the compare and suburb pages) shows its street address.
- Suburb page map: crowded tram and bus stops gather into numbered circles that split as you zoom in; the layer panel fits the screen (the stop list scrolls inside it) and the page contents list steps aside while the map is shown; a stop's popup lists each route with where it goes and how often.
- Suburb page public transport: plain summary, then the nearest stops with the walk to each, then the routes; the repeated train-to-the-city box and the stop count columns are gone.
- Commute map redesigned: questions on the left, the map always in view on the right (on phones: questions, map, then the list); tap a suburb to see its time, open it, or make that spot the destination.
- Suburb pages: public transport opens with a plain summary (how easy it is without a car, the walk to the station and how often each line runs, the most frequent tram or bus, the trip to the city). Map popups: one at a time, never hidden under the list; the stop list shows each stop name once, in full.
- Route frequencies count a trip once even when the PTV timetable files it under two services running the same day.
- Home: bright cards for the commute map and the compare page; both are also in the top bar on wide screens. The first map view fits Victoria beside the panel, and on phones the map credit and colour key no longer cover the map.
- Top bar: clear glass over the photo at the top of a page, then a solid bar along the top edge once you scroll; less crowded on phones.
- Big suburbs (over 10 km²): figures measured from the suburb centre (distances, counts within 1 km, location checks) say so on the suburb page, and on the compare page they get a ~ and are not ranked.
- Travel: "Good this weekend" ranks the month's destinations by the coming weekend's forecast (Open-Meteo).
- Travel pages: weather facts in an even grid, seasonal risks as tinted cards.

## 1.2.0 (2026-12-17)

- NSW and VIC area pages flag landslip land (NSW Landslide Risk Land, VIC Erosion Management Overlay).

- NSW area pages flag suburbs inside a Mine Subsidence District.

- VIC and NSW area pages flag suburbs whose centre is inside an aircraft noise planning area (VIC Airport Environs Overlays; NSW council ANEF contours, which do not cover Sydney Airport).

- NSW area pages explain the Loose-fill Asbestos Insulation Register and link to its official address search.

- Today, Getting around and News say when their data was last updated, and that it is not live.

- Redesign: the home page starts with "Look up a place" (what a place page shows, examples, today's warnings in one line); place pages are grouped (Safety, Living, Renting, Schools, Health, Nearby) with a bar that jumps to each; Today has a plain title, a one-line summary and is ordered by urgency; Travel splits into "Where to go" and "Practical" (driving rules, who to call, toilets near me, Eat Safe); Roads and Trains & buses share one "Getting around" tab.
- One search box: the box at the top narrows the open list as you type and picks a place on Enter; the second box in the list is gone.

- Any town or suburb now opens a page on Area safety, even where the state has no crime figures per suburb (WA, QLD, TAS, NT): weather and UV, toilets, hospitals, schools, rent, bushfire land, and a link to the wider area's crime figures.

- Followed places on the News tab show how many items within 10 km are new since your last visit.

- Bushfire prone land now covers Western Australia too, on the map and on area pages (DFES OBRM-026 via SLIP, CC BY 4.0).

- Works offline as a fallback: pages and data you have opened, and the help page, still load without signal. The network is always tried first.

- New page /help/: emergency and help lines for all of Australia, and first steps for newcomers (tax file number, Medicare, myGov, minimum wage), each linked to the official page.

- Area pages show today's high, peak UV and the sun protection times for the suburb (Open-Meteo).

- Victorian area pages show what a rental provider must tell you before you sign a lease (Consumer Affairs Victoria).

- Area pages list the nearest public toilets with opening hours and facilities (accessible, baby change, drinking water, RV dump point), from the National Public Toilet Map (CC BY 3.0 AU). Click one to see it on the map.

- Travel tab: search Brisbane food businesses for their Eat Safe hygiene star rating (Brisbane City Council, CC BY 4.0).
- New page: Driving in Australia (/driving/), the rules newcomers get caught by in each state (overseas licences, phones, speed and school zones, emergency vehicles, tolls), each linked to the official page it was checked against. Linked from the Travel tab.
- Area pages list the three nearest public hospital emergency departments with how long patients spent there in the last financial year (AIHW MyHospitals, CC BY 4.0).
- Holiday calendars to subscribe to: public and school holidays for each state, in English and Chinese (calendar/NSW.ics, calendar/zh-NSW.ics …). The Today tab shows the next public holiday and school holidays for the state in view.
- Today tab: NSW fire danger ratings for today and tomorrow in every fire weather district, with Total Fire Bans first (NSW RFS, CC BY).
- Area pages show the rent now: the latest median weekly rent for the suburb, for all homes and by 1-bed unit, 2-bed unit and 3-bed house, with the change on a year ago (NSW, VIC and SA rental bond data, CC BY 4.0). The compare table shows it too.
- School details show the government school's zone on the map (NSW, VIC and QLD).
- Faster: only the open tab's list is redrawn, and date formats are reused instead of rebuilt for every line.
- Area pages show the public primary and high school zones for the suburb (NSW, VIC and SA), with a button to draw each zone on the map. Zones come from each state's education department (CC BY).
- The Live tab is now Today: a card with how many warnings are current at each level and what each level asks you to do, and a card with the last 30 days of food recalls and cyber alerts.
- Faster on phones: the place search keeps only the best 30 suggestions instead of 15,000, so typing no longer stalls and the page is about a quarter of its former size.
- Security: a Content Security Policy limits the page to the sites it needs, the map library is checked against a fixed hash (SRI), and links to other sites no longer pass the full page address.
- New name: SettleMap Australia (澳洲安居地图), as the site now covers where to live and travel, not only safety. Marked Beta next to the name.
- Area pages show who lives in the suburb (Census 2021): residents, median age, household income and rent, renting and apartments, languages spoken at home, and the suburb's socio-economic decile in its state (ABS SEIFA).
- Compare up to three suburbs side by side: crime rate, rent, income and more. Add them from any area page.
- News now carries national food recalls from Food Standards Australia New Zealand (CC BY 4.0).
- Fixed: police news had stopped updating (a code slip in the last release). A removed outlet no longer shows as "not reachable", and old data files can't bring removed outlets back. QLDTraffic is no longer read: its shared key is over quota most runs, and drivers get the same closures in Google Maps and Waze.
- Travel is now a section of the map, after Schools: pick a month and the 50 places are listed best first, with pins coloured by how good the month is. Each place still has its own page. The home page is now Area safety.
- Travel pages credit Open-Meteo and Copernicus (CAMS air quality, ERA5 climate), and photo credits note that pictures are resized.
- New: travel pages. /travel/ lists 50 places across Australia; pick a month and the best ones come first. Each place (/travel/cairns/ and so on, in English and Chinese) has the month-by-month weather, school and public holidays, seasonal risks (stingers, cyclones, bushfire seasons, crocodiles, snow chains, heat) with the official page for each, the weather now and this week, recent warnings within 60 km and a box for visitors' notes. Holidays and risks come from state government pages; climate from Open-Meteo (ERA5); photos from Wikimedia Commons with credits.
- Travel pages also link to the state's park alerts page, show what's worth seeing each month (whale and turtle seasons, wildflowers), and the rules visitors trip over: park fees, drones, quarantine on fruit and plants, dogs on beaches. The visitors' notes form ignores bots.
- Sources: the list's "Where the data comes from" count and the Sources page now count the same thing (they said 73 and 106).
- Chinese headlines: the server's translations are used first; the browser's own translator only fills gaps once they have loaded (it turned "rafters" into roof beams).
- Sources: a source that has not worked for two weeks or more is listed at the top of the Sources page, so dead feeds get fixed or removed.
- News: only sources whose licence or terms allow it. We checked every news outlet's terms (ABC, SBS, Nine, Seven West, ACM, News Corp and smaller sites) and none allows showing its headlines on a website without permission, and YouTube's robots.txt disallows channel feeds, so they are no longer read. Their stories have left the news list and the 90-day archive. News now has police media releases (QLD, TAS, NT) and Australian Cyber Security Centre advisories; an outlet can come back with written permission.
- Live and warnings: only feeds whose terms clearly allow showing them on a public site. NSW RFS and Queensland Fire Department stay; BoM weather and flood warnings (personal use only), VicEmergency, Emergency WA, TasALERT and ACT ESA are no longer read, nor QPWS park alerts or the ICSEA school index. Places are found from the ABS localities list instead of OpenStreetMap's Nominatim. Tasmanian and NT police releases are shown as written, not translated, as their terms ask.
- Roads: Western Australia's live incidents and closures (Main Roads WA), and closed or 4WD-only outback roads in South Australia (Birdsville, Strzelecki and Oodnadatta tracks and more). "All lanes open" is no longer shown in red.
- The top bar no longer cuts off the language switch on laptop widths (1100–1340 px).
- Area safety: NT ranks its seven police regions (it said "no data"); a shared link with a state opens that state's ranking; WA and TAS show only the "no data" note. Searching a place while a suburb is open closes the suburb; "Darwin" opens the Darwin region.
- Area pages: "Recent news" leaves out city-wide stories that have no spot; schools nearby show their level and sector; Chinese pages show state names and Chinese months; VIC's figures read "Jul 2025 – Jun 2026", not "June 2026"; the crash rate sits with the serious crashes it counts.
- Schools: NSW support-needs, behaviour, mental-health and hospital schools count as Special; an "Other" chip covers the rest; the "news this week" count on a school only counts this week. "See area" then Back returns to the searched place; the school dots on Area safety no longer keep the Schools tab's filters. "St. Mary" finds St Mary's.
- Roads: planned events are hidden under All with roadworks, so the count matches the list; a search that only matches hidden types offers them.
- About: "Open the map" keeps the language. Sources: links to a section (#sp-crime, #contact) scroll to it below the header; NT Police crime data is listed; the coverage table follows the data.
- Section tabs count what the picked state (or searched place) has, and say "no data" where that state has no open data. Picking a state shows the whole state in every list at once, not just the part of the map in view; Area safety no longer shows the previous state's ranking for WA, TAS or NT.
- No scheduled updates: the data refreshes on each push or by hand.
- Updates stop before publishing when the live site can't be read, instead of rebuilding the archive from empty. Crime stats, crashes, schools, cameras and police stations keep their previous data when a source fails; police news and emergency feeds keep their last items for a while.
- NSW RFS times are right in winter (they were an hour early outside daylight saving). Planned road works that haven't started are left out. A cancelled trip tonight is no longer dropped in the morning.
- Large phones on their side (915–932 px) keep the list usable.
- Fixes from a data check: BoM warning links point to the Bureau's warnings page (the old product pages are gone); heatwaves are "watch and act" at most, not emergencies.
- Roads: NSW events that QLDTraffic carries are labelled NSW, not QLD; repeated events at one spot show once; transit notices open for months with no end ("stop change from 28 Feb") are dropped.
- Live: QLD fire call-outs show their own start time and the road ("Vegetation fire – Blackall Jericho Rd, Blackall"), not the feed's publish time; ACT incidents get their time; TasALERT incidents show the suburb (they showed "[object Object]"); repeats from one agency at one spot show once.
- Satellite hotspots outside Australia (PNG, Indonesia, Timor-Leste, open sea) are left out.
- Area safety: places with few residents say why their rate per resident looks high. News category Fire is now "Fire & hazards", since it holds floods and evacuations too.
- Phones: Back works in one press after a detail sheet is closed by a tab, filter or search; opening a shared suburb link adds no extra Back steps.
- Phones on their side: the list is a column on the left with the map beside it (the bottom sheet left no room for a single card).
- Phones: filters scroll away with the list at half height; map credits sit above the sheet; Near me shows one "location not available" note, not one per tap; the keyboard closes after a search; small buttons have finger-sized tap areas; the place name in the scope bar no longer shrinks to one letter.
- The list follows only the part of the map you can see, not the part under the header and list.
- Closing About or Sources and pressing Back no longer reopens it; the page that opens takes keyboard focus.
- Share shows the link to copy when the phone can neither share nor copy; it always shares the latest filters.
- The theme button changes what you see on every tap. Chinese searches such as 车祸 or 枪击 also match English headlines.
- Fixed a dashed box and fixed height on scrollable chip rows and section tabs (a class name clash).
- Data that loads late no longer drops keyboard focus or typed text in the list search.
- Area safety: Back and Forward step through the suburbs you opened; a link to an unknown suburb shows the area list.
- Searching a place in another state switches the state picker to it; opening a suburb clears the old "around a place" filter. Hobart finds Hobart TAS; Darwin and Cairns narrow the current section instead of jumping to Area safety.
- Share links keep a searched place and its radius (never the reader's own location). "Near me" can no longer be saved as a place.
- Empty lists with filters offer Clear filters first; school level counts follow the sector and entry filters. Live's first chip reads "Warnings" while routine incidents are folded.
- Old satellite hotspot data says how old it is. Saving a place stores its position, and both ways of saving keep the latest 10.
- Beach card says "No forecast" when Beachwatch gives none, instead of "Pollution unlikely".
- News: a story set in an Australian suburb that shares a foreign city's name stays; archived crime stories keep their category; transit cancellations with a time window ("between 6pm and 9pm") stay until the window ends.
- Dark mode: follows the device, with an Auto / Light / Dark button in the header; the map darkens too.
- My places: save any searched suburb with ☆; News, Live, Roads and Transit show what is near each one, red when a warning is in force within 20 km.
- Near me on Live, Roads and Transit. Detail panels for Australia-wide items drop the empty map.
- Wider list ("Expand list"): header in two short rows, as many columns as the screen fits, Area safety ranking in columns.
- Reading one story no longer shrinks the list: closing the detail returns the map to where it was.
- Chinese titles for earthquakes and BoM warnings.
- Live: earthquakes in and around Australia from Geoscience Australia (magnitude 2.5 and up, or felt).
- Live: Bureau of Meteorology weather warnings beyond floods: heatwave, severe weather, thunderstorm, fire weather, marine wind, tropical cyclone; placed at the middle of the warning's districts.
- News: ACSC cyber security alerts under Cyber, Australia-wide.
- Place search data for every suburb and locality in Australia (ABS), in localities.json.
- Trains & buses: cancelled trips leave the list an hour after their departure; alerts whose time is over are dropped.
- Live: NSW beach water (Beachwatch pollution forecast and grade) as a map layer and card; on by default November to March.
- Search finds every suburb and town in Australia, not only those with crime figures, and says so when nothing matches.
- Share links keep the filters, the open suburb and the map view; a Share button copies the link or opens the phone's share sheet.
- Active filters show by name, each removable, with Clear all. An empty list says what emptied it and offers the way back.
- Hovering or focusing a card lifts its pin, or the bubble it sits in, on the map.
- Live is grouped by warning level. News adds Rescue and Courts categories; fewer stories land in Other.
- The list follows the map from the first view, after a suburb is cleared, and after a detail closes; chip counts match the list.
- Old data shows its date ("Updated 11 Dec, 6:19 pm"); hotspot ages count from now, not from when the file was built.
- Feeds that only matter by day (news, translation, roads) slow down between 1am and 6am Sydney time; emergencies never do.
- Keyboard: Enter on a card moves into its detail, Escape returns to the card. Phones: Back closes an open detail.
- New Trains & buses tab (/transit/): cancellations, detours and stop closures, split out of Roads.
- Live: routine incidents folded under one button; satellite hotspots show 6 hours by default.
- Roads: serious-crash heat map off by default and only downloaded when switched on.
- Area safety: crime rates and recent incidents are two views; the ranking follows the map when zoomed in.
- News: video clips join the story they cover; multi-story bulletins are not placed on the map.
- Incident archive: one entry per story.
- Air quality works again.
- Each data feed runs on its own interval (runs.json), whatever triggers the workflow.
- Smoother pages: lighter background prefetch, batched redraws, map thumbnails drawn when idle.
- Phones: shorter top-bar labels, the open tab scrolls into view, a fade shows more tabs.
- Fixed: transit alerts without a route type were all labelled tram.

- Anonymous visit counts (GoatCounter, no cookies); crawlers and automated browsers are not counted.
- Train, tram, bus and ferry disruptions for NSW and VIC, ready to switch on with free keys (TFNSW_KEY, TRANSPORT_VIC_KEY).
- Data now updates on schedule again (the 15-minute schedule never ran).
- Chinese pages at /zh/ (/zh/news/, ...) with Chinese titles and descriptions; every page names its other-language twin.
- Faster: the page paints before the map engine and fonts arrive; Area safety and Schools data load in the background; map thumbnails are kept between visits.
- News that only names a city shows as a circle around the city, not a pin. Stories set overseas are left out.
- A broken or missing data file empties only its own section.
- Area safety: click the open suburb again, or press Escape, to close it.
- Fixed: stories disappeared once they left the outlet's feed.

## 0.9.0-beta.1 (2026-12-10)

First public beta.

- News, live emergencies, roads and transport, suburb safety and schools on one map, in English and Chinese.
- Sources page with every feed, its terms and its last update; About page with a contact form.
- Headlines translated on the server, so every browser shows them in the reader's language.
- Feeds read on a schedule that fits each provider's limits; a failing source keeps its last good data.
- Per-page titles, descriptions and share images for search and link previews.
