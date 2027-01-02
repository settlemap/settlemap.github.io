// Local server: serves public/ and the files in data/ the same way GitHub Pages serves dist/.
import { createServer } from 'node:http';
import { gzipSync, brotliCompressSync, constants as zc } from 'node:zlib';
import { readFile, stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { extname, join, normalize } from 'node:path';
import { splitWildlife, wildlifeIndex, speciesIndex, DATASET_KEYS, dropInlandMarine, vicCoast } from './scripts/lib/wildlife.mjs';
// Wildlife as build.mjs publishes it: sea-only records far inland dropped, statewide months alongside.
async function wildData() {
  const all = await readFile(join(root, 'data', 'wildlife-vic.json'), 'utf8').then(JSON.parse, () => null);
  if (!all) return { all: null, months: {} };
  const mo = await readFile(join(root, 'data', 'wildlife-months-vic.json'), 'utf8').then(JSON.parse, () => ({}));
  const states = await readFile(join(root, 'public', 'states.geojson'), 'utf8').then(JSON.parse, () => null);
  return dropInlandMarine(all, mo.species || {}, mo.marine, vicCoast(states));
}

const PORT = Number(process.env.PORT) || 4400;
const root = new URL('.', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.geojson': 'application/geo+json', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.ics': 'text/calendar; charset=utf-8' };

// Data refresh uses the same schedule as the hosted site (scripts/update.mjs). Off by default so a local
// server doesn't spend the providers' quotas; REFRESH=1 npm start runs it every 15 minutes.
if (process.env.REFRESH) {
  const update = () => execFile(process.execPath, [join(root, 'scripts/update.mjs')], { maxBuffer: 1e7 }, (err, out) => console.log(err ? `update failed: ${err.message.split('\n')[0]}` : out));
  update();
  setInterval(update, 15 * 60 * 1000);
}

const packed = new Map(); // compressed responses by file + version + encoding
createServer(async (req, res) => {
  // Local only: let pages reach the live Worker run with `npx wrangler dev --port 8799` (ops/live).
  const end = res.end.bind(res);
  res.end = (body, ...rest) => end(typeof body === 'string' && body.includes('connect-src') ? body.replace("connect-src 'self'", "connect-src 'self' http://localhost:8799") : body, ...rest);
  const url = new URL(req.url, 'http://x').pathname;
  // Sitemap built from the request's own host, so it is right wherever the site is deployed.
  const base = `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host}`;
  if (url === '/robots.txt') { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end(`User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`); }
  if (url === '/sitemap.xml') {
    const _b = `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host}`;
    res.writeHead(200, { 'Content-Type': 'application/xml' });
    return res.end(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['', 'news', 'live', 'roads', 'transit', 'safety', 'schools', 'travel', 'sources', 'about'].map((k) => `  <url><loc>${base}/${k}${k ? "/" : ""}</loc></url>`).join('\n')}\n</urlset>\n`);
  }
  const rcm = url.match(/^(\/zh)?\/vic\/records\/$/);
  if (rcm) try {
    const { recordsPage, loadRecords } = await import(`./scripts/records-page.mjs?t=${Date.now()}`);
    res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' });
    return res.end(recordsPage(rcm[1] ? 'zh' : 'en', { data: loadRecords(new URL('.', import.meta.url)) }));
  } catch (e) { console.error(e); res.writeHead(500, { 'Content-Type': 'text/plain' }); return res.end(String(e.stack || e)); }
  // Council pages, drawn on each request from the suburb records and the council files.
  const com = url.match(/^(\/zh)?\/vic\/council\/(?:([\w-]+)\/)?$/);
  if (com) try {
    const { loadSuburbKit } = await import(`./scripts/suburb-pages.mjs?t=${Date.now()}`);
    const { loadCouncils } = await import(`./scripts/council-data.mjs?t=${Date.now()}`);
    const { councilPage, councilIndex } = await import(`./scripts/council-pages.mjs?t=${Date.now()}`);
    const kit = await loadSuburbKit(new URL('.', import.meta.url));
    const co = kit && loadCouncils(new URL('.', import.meta.url), kit), lang = com[1] ? 'zh' : 'en';
    const c = co && com[2] && co.list.find((x) => x.slug === com[2]);
    if (co && (!com[2] || c)) { res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' }); return res.end(c ? councilPage(c, lang, { pokies: co.pokies }) : councilIndex(co.list, lang)); }
  } catch (e) {
    // A module that fails to load (shared files are cached between requests) must not take the dev server down.
    console.error(e); res.writeHead(500, { 'Content-Type': 'text/plain' }); return res.end(String(e.stack || e));
  }
  // Suburb pages, rendered on each request the same way build.mjs writes them (template + render.js reloaded each time).
  const sm = url.match(/^(\/zh)?\/vic\/(?:([\w-]+)\/)?$/);
  if (sm) {
    const { loadSuburbKit, suburbPage, suburbIndex } = await import(`./scripts/suburb-pages.mjs?t=${Date.now()}`);
    const kit = await loadSuburbKit(new URL('.', import.meta.url));
    const lang = sm[1] ? 'zh-Hans' : 'en';
    if (kit && (!sm[2] || kit.index.some(([id]) => id === `vic/${sm[2]}`))) {
      res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' });
      return res.end(sm[2] ? suburbPage(kit.record(`vic/${sm[2]}`), lang, kit) : suburbIndex(kit, lang));
    }
  }
  // Travel pages are rendered from content/travel/ on each request (build.mjs writes them as files).
  // /travel/ itself is a section of the map (index.html); travel.json is its list, made the same way as in build.mjs.
  // Holiday calendars, made the same way as in build.mjs, and the holiday list behind them.
  if (url === '/holidays.json') { res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-cache' }); return res.end(await readFile(join(process.cwd(), 'content/travel/holidays.json'))); }
  const bm = url.match(/^\/calendar\/(zh-)?bins-(\w+)\.ics$/);
  if (bm) {
    const { binNightIcs, BIN_DAYS } = await import(`./scripts/lib/ics.mjs?t=${Date.now()}`);
    const d = BIN_DAYS.find((x) => x.toLowerCase() === bm[2]);
    if (d) { res.writeHead(200, { 'Content-Type': TYPES['.ics'] }); return res.end(binNightIcs(d, { zh: !!bm[1], link: 'https://www.casey.vic.gov.au/find-your-bin-collection-day' })); }
  }
  const cm = url.match(/^\/calendar\/(zh-)?([A-Z]+)\.ics$/);
  if (cm) {
    const { holidaysIcs, STATE_EN } = await import(`./scripts/lib/ics.mjs?t=${Date.now()}`);
    const hol = JSON.parse(await readFile(join(process.cwd(), 'content/travel/holidays.json'), 'utf8'))[cm[2]];
    const { T } = await import('./public/i18n.js');
    if (hol) { res.writeHead(200, { 'Content-Type': TYPES['.ics'] }); return res.end(holidaysIcs(cm[2], hol, cm[1] ? { zh: true, stateName: T['zh-Hans'].states[cm[2]] } : { stateName: STATE_EN[cm[2]] })); }
  }
  // One school zone outline, the same file build.mjs writes as zones/<i>.json.
  const zm = url.match(/^\/zones\/(\d+)\.json$/);
  if (zm) {
    for (const st of ['NSW', 'VIC', 'QLD', 'SA']) {
      const geo = await readFile(join(process.cwd(), 'data', `zones-${st}.json`), 'utf8').then((t) => JSON.parse(t).geo).catch(() => ({}));
      if (geo[zm[1]]) { res.writeHead(200, { 'Content-Type': TYPES['.json'] }); return res.end(JSON.stringify(geo[zm[1]])); }
    }
  }
  if (url === '/travel.json') {
    const { travelList } = await import(`./scripts/travel.mjs?t=${Date.now()}`);
    res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-cache' }); return res.end(JSON.stringify(travelList()));
  }
  if (url === '/updates.json') {
    const { readUpdates } = await import(`./scripts/updates-page.mjs?t=${Date.now()}`);
    const u = readUpdates(); res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify({ note: u.notes[0] || null, version: u.releases[0]?.version || '', releases: u.releases, notes: u.notes }));
  }
  const hm = url.match(/^(\/zh)?\/help\/?$/);
  if (hm) {
    const { helpPage } = await import(`./scripts/help.mjs?t=${Date.now()}`);
    res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' }); return res.end(helpPage(hm[1] ? 'zh' : 'en'));
  }
  const cxm = url.match(/^(\/zh)?\/corrections\/?$/);
  if (cxm) {
    const { correctionsPage } = await import(`./scripts/corrections.mjs?t=${Date.now()}`);
    res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' }); return res.end(correctionsPage(cxm[1] ? 'zh' : 'en'));
  }
  const mem = url.match(/^(\/zh)?\/me\/?$/);
  if (mem) {
    const { mePage } = await import(`./scripts/me-page.mjs?t=${Date.now()}`);
    res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' }); return res.end(mePage(mem[1] ? 'zh' : 'en'));
  }
  const dzm = url.match(/^(\/zh)?\/disruptions\/?$/);
  if (dzm) {
    const { disruptionsPage } = await import(`./scripts/disruptions-page.mjs?t=${Date.now()}`);
    res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' }); return res.end(disruptionsPage(dzm[1] ? 'zh' : 'en'));
  }
  const dzf = url.match(/^(\/zh)?\/disruptions\.xml$/);
  if (dzf) {
    const { dzFeed } = await import(`./scripts/lib/dz-feed.mjs?t=${Date.now()}`);
    const dz = JSON.parse(await readFile(new URL('./data/disruptions-vic.json', import.meta.url), 'utf8').catch(() => 'null'));
    res.writeHead(200, { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'no-cache' }); return res.end(dzFeed(dz, { lang: dzf[1] ? 'zh' : 'en' }));
  }
  const fum = url.match(/^(\/zh)?\/fuel\/?$/);
  if (fum) {
    const { fuelPage } = await import(`./scripts/fuel-page.mjs?t=${Date.now()}`);
    res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' }); return res.end(fuelPage(fum[1] ? 'zh' : 'en'));
  }
  const otm = url.match(/^(\/zh)?\/ontime\/?$/);
  if (otm) {
    const { ontimePage } = await import(`./scripts/ontime-page.mjs?t=${Date.now()}`);
    res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' }); return res.end(ontimePage(otm[1] ? 'zh' : 'en'));
  }
  const cpm = url.match(/^(\/zh)?\/compare\/?$/);
  if (cpm) {
    const { comparePage } = await import(`./scripts/compare-page.mjs?t=${Date.now()}`);
    res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' }); return res.end(comparePage(cpm[1] ? 'zh' : 'en'));
  }
  const cmm = url.match(/^(\/zh)?\/commute\/?$/);
  if (cmm) {
    const { commutePage } = await import(`./scripts/commute-page.mjs?t=${Date.now()}`);
    res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' }); return res.end(commutePage(cmm[1] ? 'zh' : 'en'));
  }
  const dm = url.match(/^(\/zh)?\/driving\/?$/);
  if (dm) {
    const { drivingPage } = await import(`./scripts/driving.mjs?t=${Date.now()}`);
    res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' }); return res.end(drivingPage(dm[1] ? 'zh' : 'en'));
  }
  const fm = url.match(/^(\/zh)?\/(school|hospital)\/([a-z0-9-]+)\/?$/);
  if (fm) {
    const F = await import(`./scripts/facility-pages.mjs?t=${Date.now()}`);
    const [slugs, page] = fm[2] === 'school' ? [F.schoolSlugs, F.schoolPage] : [F.hospitalSlugs, F.hospitalPage];
    if (slugs().includes(fm[3])) {
      let html; try { html = page(fm[3], fm[1] ? 'zh' : 'en'); } catch (e) { console.error(e); res.writeHead(500); return res.end(String(e.stack)); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }); return res.end(html);
    }
  }
  const spm = url.match(/^(\/zh)?\/see\/([a-z0-9-]+)\/?$/);
  if (spm) {
    const { spotPage, spotSlugs } = await import(`./scripts/spots.mjs?t=${Date.now()}`);
    if (spotSlugs().includes(spm[2])) {
      let html; try { html = spotPage(spm[2], spm[1] ? 'zh' : 'en'); } catch (e) { console.error(e); res.writeHead(500); return res.end(String(e.stack)); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }); return res.end(html);
    }
  }
  const tm = url.match(/^(\/zh)?\/travel\/([a-z0-9-]+)\/?$/);
  if (tm) {
    const { travelPage, travelSlugs } = await import(`./scripts/travel.mjs?t=${Date.now()}`); // re-read edits without a restart
    if (travelSlugs().includes(tm[2])) {
      let html; try { html = travelPage(tm[2], tm[1] ? 'zh' : 'en'); } catch (e) { console.error(e); res.writeHead(500); return res.end(String(e.stack)); } // a bad edit shouldn't stop the server
      res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' }); return res.end(html);
    }
  }
  // Generated data lives in data/; a few fixed files (state outlines) ship in public/.
  // Wildlife per suburb, split from data/wildlife-vic.json the way build.mjs does.
  if (url === '/wildlife/datasets.json') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ keys: DATASET_KEYS })); }
  const sp = url.match(/^\/wildlife\/sp\/(\d+)\.json$/);
  if (sp) {
    const md = await readFile(join(root, 'data', 'wildlife-media-vic.json'), 'utf8').then(JSON.parse, () => null);
    const one = md?.species?.[sp[1]];
    res.writeHead(one ? 200 : 404, { 'content-type': 'application/json' }); return res.end(JSON.stringify(one || {}));
  }
  if (url === '/places-vic.json') {
    const { placeIndex } = await import('./scripts/facility-pages.mjs');
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' }); res.end(JSON.stringify({ places: placeIndex() })); return;
  }
  if (url === '/wildlife/index.json' || url === '/wildlife/species.json' || /^\/wildlife\/vic\/[\w-]+\.json$/.test(url)) {
    const { all, months } = await wildData();
    if (!all) { res.writeHead(404, { 'content-type': 'application/json' }); return res.end('{}'); }
    const out = url === '/wildlife/index.json' ? { updated: all.updated, suburbs: wildlifeIndex(all) }
      : url === '/wildlife/species.json' ? { updated: all.updated, species: speciesIndex(all, months) }
      : splitWildlife(all)[url.slice(10, -5)] || { a: [] }; // as build.mjs: an empty list, not a 404
    res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(out));
  }
  // Suburb page records (data/suburbs/**), served the way build.mjs copies them.
  const inData = /^\/(suburbs\/[\w/-]+|commute-at(?:-\w+)?\/(?:\d+|index)|[\w-]+)\.(geo)?json$/.test(url) && (await stat(join(root, 'data', url)).then(() => true, () => false));
  const file = inData ? join(root, 'data', url)
    : join(root, 'public', normalize(url === '/' || /^(\/zh)?\/(news|live|roads|transit|safety|schools|travel|wildlife|sources|about|updates|notes)?\/?$/.test(url) ? '/index.html' : url).replace(/^(\.\.[/\\])+/, ''));
  try {
    // ETag from size + mtime: unchanged files answer 304 with no body, so big map data downloads once.
    const st = await stat(file);
    const etag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`;
    const head = { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', ETag: etag, Vary: 'Accept-Encoding' };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, head); return res.end(); }
    const ae = req.headers['accept-encoding'] || '';
    const enc = /\bbr\b/.test(ae) ? 'br' : /gzip/.test(ae) ? 'gzip' : '';
    // Compressed copies are kept in memory per version, so each file is compressed once, not per request.
    const key = `${file}|${etag}|${enc}`;
    let body = packed.get(key);
    if (!body) {
      const raw = await readFile(file);
      body = !enc || raw.length <= 1024 ? raw : enc === 'br' ? brotliCompressSync(raw, { params: { [zc.BROTLI_PARAM_QUALITY]: 9 } }) : gzipSync(raw, { level: 9 });
      for (const k of [...packed.keys()]) if (k.startsWith(`${file}|`) && !k.startsWith(`${file}|${etag}|`)) packed.delete(k); // drop old versions
      packed.set(key, body);
    }
    res.writeHead(200, enc && st.size > 1024 ? { ...head, 'Content-Encoding': enc } : head);
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(PORT, () => console.log(`http://localhost:${PORT}`));
