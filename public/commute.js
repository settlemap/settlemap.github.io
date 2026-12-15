// /commute/: step 1 says where you need to get to (an address, a spot on the map, or a common place), step 2 how
// long you will travel; the list (shortest first) and the map follow. The choice lives in the address
// (?to=monash&in=45, or ?at=-37.8,145.1&n=Name&in=45) so it can be shared, and is remembered.
import { T } from './i18n.js';
import { LIMITS, COLOURS, FAR, band, destFrom } from './lib/commute-map.js';
import { nearestCell, decode, geocode, reverse } from './lib/commute-at.js';
import { startMosaic, redrawMosaic } from './lib/mosaic.js';
import { startPreview } from './lib/preview.js';

const zh = location.pathname.startsWith('/zh/'), W = T[zh ? 'zh-Hans' : 'en'].cmp, base = zh ? '/zh' : '';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const store = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ } };
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const q = new URLSearchParams(location.search);
let data = null, grid = null, geo = null, map = null, marker = null, popup = null, picking = false, hits = [];
const names = new Map(), byName = new Map();
let limit = LIMITS.includes(+q.get('in')) ? +q.get('in') : 45;
// dest: { id } for a common place, or { at: [lat, lng], name } for any spot. times: Map suburb id -> trip.
let dest = null, times = new Map();

function how(x) {
  if (x.kind === 'walk') return W.walk;
  const ride = x.kind === 'train' ? fill(W.line, { r: x.route }) : fill(x.kind === 'tram' ? W.tram : W.bus, { r: x.route });
  return x.legs > 1 ? fill(W.first, { r: ride, n: x.legs - 1 }) : fill(W.direct, { r: ride });
}
const common = () => data.dests.find((x) => x.id === dest?.id);
const destName = () => (dest?.id ? (zh ? common().zh : common().en) : dest?.name || W.here);
const destAt = () => (dest?.id ? common()?.at : dest?.at);

function limits() {
  $('#cmp-lims').innerHTML = LIMITS.map((l, i) => `<button type="button" data-in="${l}" aria-pressed="${l === limit}"><i style="background:${COLOURS[i]}"></i>${esc(fill(W.min, { n: l }))}</button>`).join('');
}

async function choose(d, { save = true } = {}) {
  dest = d; picking = false; pickUi(); popup?.remove();
  $('#cmp-res').textContent = W.loading;
  if (d.id) {
    const col = data.dests.findIndex((x) => x.id === d.id);
    times = new Map(Object.entries(data.suburbs).filter(([, v]) => v[col]).map(([id, v]) => [id, { min: v[col][0], leave: v[col][1], kind: v[col][2], route: v[col][3], legs: v[col][4] }]));
    $('#cmx-common').value = d.id;
  } else {
    $('#cmx-common').value = '';
    grid ??= await fetch('/commute-at/index.json').then((r) => r.json()).catch(() => null);
    const c = grid && nearestCell(grid.cells, d.at, 0.9);
    times = c ? decode(await fetch(`/commute-at/${c.i}.json`).then((r) => r.json()), grid) : new Map();
    dest = { ...d, outside: !c };
  }
  if (save) { store('cm-dest', d.id || null); store('cm-at', d.id ? null : JSON.stringify({ at: d.at, name: d.name })); }
  setUrl(); results(); drawDest(true);
}

function results() {
  if (!dest) { $('#cmx-hint').hidden = true; $('#cmx-dest').textContent = ''; $('#cmp-res').textContent = W.pick; $('#cmp-list').innerHTML = ''; paint(); return; }
  $('#cmx-dest').innerHTML = `<b>${esc(fill(W.destIs, { to: destName() }))}</b>${dest.id ? '' : `<small>${esc(dest.outside ? W.outside : W.destNear)}</small>`}`;
  const list = [...times].filter(([id, x]) => x.min <= limit && names.has(id)).map(([id, x]) => ({ id, ...x, name: names.get(id)[0], postcode: names.get(id)[1] }))
    .sort((a, b) => a.min - b.min || a.name.localeCompare(b.name));
  $('#cmp-res').textContent = fill(W.found, { n: list.length, m: limit, to: destName() });
  $('#cmx-hint').hidden = !list.length;
  $('#cmp-list').innerHTML = list.length ? list.map((x) => `<li data-id="${x.id}"><a href="${base}/vic/${x.id}/"><i style="background:${COLOURS[band(x.min)]}"></i><span class="cmp-name">${esc(x.name)}<small>${esc(x.postcode)}</small></span>`
    + `<b>${esc(fill(W.min, { n: x.min }))}</b><span class="cmp-how">${esc(fill(W.leave, { t: x.leave }))} · ${esc(how(x))}</span></a></li>`).join('')
    : `<li class="cmp-none">${esc(dest.outside ? W.outside : W.none)}</li>`;
  paint();
}

function setUrl() {
  const p = new URLSearchParams();
  if (dest?.id) p.set('to', dest.id); else if (dest?.at) { p.set('at', dest.at.map((v) => v.toFixed(5)).join(',')); if (dest.name) p.set('n', dest.name); }
  if (dest) p.set('in', limit);
  history.replaceState(null, '', location.pathname + (dest ? `?${p}` : ''));
}

// Map: suburb outlines filled by band; suburbs past the limit grey, so the reachable area stands out.
function paint() {
  if (!map?.getSource('sub')) return;
  for (const f of geo.features) {
    const m = times.get(byName.get(f.properties.n.toLowerCase()))?.min;
    f.properties.c = m != null && m <= limit ? COLOURS[band(m)] : FAR;
    f.properties.o = m != null && m <= limit ? 0.62 : 0.18;
  }
  map.getSource('sub').setData(geo);
}
function drawDest(move) {
  const at = destAt(); if (!map || !at) return;
  if (!marker) { const el = document.createElement('div'); el.className = 'cmx-pin'; marker = new window.maplibregl.Marker({ element: el, anchor: 'bottom' }); }
  marker.setLngLat([at[1], at[0]]).addTo(map);
  if (!move) return;
  // Frame the destination and every suburb you can reach in time, so nothing coloured is off screen.
  const b = new window.maplibregl.LngLatBounds([at[1], at[0]], [at[1], at[0]]);
  for (const f of geo.features) { const m = times.get(byName.get(f.properties.n.toLowerCase()))?.min; if (m != null && m <= limit) b.extend(centre(f)); }
  map.fitBounds(b, { padding: 70, maxZoom: 12.5, duration: reduce ? 0 : 700 });
}

// Hover (or focus) a suburb in the list or on the map: its outline lights up, its name and time show beside it, and
// a line runs from it to the destination. The list card for a suburb hovered on the map lights up too.
const centreOf = new Map(); // feature name -> [lng, lat], the middle of its outline's bounding box
function centre(f) {
  if (centreOf.has(f.properties.n)) return centreOf.get(f.properties.n);
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  const walk = (x) => { if (typeof x[0] === 'number') { a = Math.min(a, x[0]); b = Math.min(b, x[1]); c = Math.max(c, x[0]); d = Math.max(d, x[1]); } else x.forEach(walk); };
  walk(f.geometry.coordinates); const m = [(a + c) / 2, (b + d) / 2]; centreOf.set(f.properties.n, m); return m;
}
let hot = null, hotN = null, tip = null;
function hover(id) {
  if (hot === id || !map?.getSource('sub')) return;
  if (hotN) map.setFeatureState({ source: 'sub', id: hotN }, { hot: false });
  hotN = null;
  document.querySelector('#cmp-list li.hot')?.classList.remove('hot');
  hot = id; tip?.remove(); tip = null;
  const link = { type: 'FeatureCollection', features: [] };
  if (id) {
    const name = names.get(id)?.[0], f = geo.features.find((g) => g.properties.n.toLowerCase() === name?.toLowerCase());
    document.querySelector(`#cmp-list li[data-id="${id}"]`)?.classList.add('hot');
    if (f) {
      hotN = f.properties.n; map.setFeatureState({ source: 'sub', id: hotN }, { hot: true });
      const c = centre(f), x = times.get(id), at = destAt();
      tip = new window.maplibregl.Popup({ closeButton: false, closeOnClick: false, className: 'cmx-tip', offset: 8 }).setLngLat(c)
        .setHTML(`<b>${esc(name)}</b>${x ? ` · ${esc(fill(W.min, { n: x.min }))}` : ''}`).addTo(map);
      if (at && x) link.features.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: [c, [at[1], at[0]]] } });
    }
  }
  map.getSource('link')?.setData(link);
}
const listEl = document.getElementById('cmp-list');
listEl.addEventListener('mouseover', (e) => { const li = e.target.closest('li[data-id]'); if (li) hover(li.dataset.id); });
listEl.addEventListener('focusin', (e) => { const li = e.target.closest('li[data-id]'); if (li) hover(li.dataset.id); });
listEl.addEventListener('mouseleave', () => hover(null));

// A spot picked on the map gets its street address once the lookup answers (it stays "the spot you picked" if not).
async function named(at) {
  const name = await reverse(at).catch(() => '');
  if (!name || dest?.at !== at) return;
  dest = { ...dest, name }; store('cm-at', JSON.stringify({ at, name })); setUrl(); results();
}
function pickUi() {
  $('#cmx-pick').setAttribute('aria-pressed', picking); $('#cmx-banner').hidden = !picking;
  if (map) map.getCanvas().style.cursor = picking ? 'crosshair' : '';
}

function key() {
  $('#cmp-key').innerHTML = LIMITS.map((l, i) => `<span><i style="background:${COLOURS[i]}"></i>${esc(i ? fill(W.band, { a: LIMITS[i - 1], b: l }) : fill(W.upTo, { n: l }))}</span>`).join('')
    + `<span><i style="background:${FAR}"></i>${esc(W.longer)}</span>`;
}

document.addEventListener('click', (e) => {
  const l = e.target.closest('[data-in]');
  if (l) { limit = +l.dataset.in; limits(); setUrl(); results(); drawDest(true); return; }
  const h = e.target.closest('[data-hit]');
  if (h) { const x = hits[+h.dataset.hit]; $('#cmx-hits').hidden = true; choose({ at: x.at, name: x.name }); return; }
  const g = e.target.closest('[data-go]');
  if (g) { const at = g.dataset.go.split(',').map(Number); choose({ at, name: '' }).then(() => named(at)); }
});
$('#cmx-pick').addEventListener('click', () => { picking = !picking; pickUi(); if (picking && innerWidth < 900) $('#cmp-map').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); });
$('#cmx-common').addEventListener('change', (e) => { if (e.target.value) choose({ id: e.target.value }); });
$('#cmx-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = $('#cmx-q').value.trim(); if (!text) return;
  const box = $('#cmx-hits'); box.hidden = false; box.innerHTML = `<li class="mut">${esc(W.loading)}</li>`;
  try { hits = await geocode(text); } catch { box.innerHTML = `<li class="mut">${esc(W.geoFail)}</li>`; return; }
  if (hits.length === 1) { box.hidden = true; choose({ at: hits[0].at, name: hits[0].name }); return; }
  box.innerHTML = hits.length ? hits.map((x, i) => `<li><button type="button" data-hit="${i}">${esc(x.name)}</button></li>`).join('') + `<li class="cmx-osm">${esc(W.osm)}</li>`
    : `<li class="mut">${esc(W.noHit)}</li>`;
});

function startMap() {
  const ml = window.maplibregl; if (!ml || !geo) return;
  map = new ml.Map({ container: 'cmp-map', style: 'https://tiles.openfreemap.org/styles/positron', center: [144.96, -37.81], zoom: 9.4, attributionControl: { compact: true }, cooperativeGestures: innerWidth < 900 });
  map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
  window.__map = map;
  map.on('load', () => {
    // The compact credit opens itself on load; close it so it does not cover the map on phones.
    document.querySelector('#cmp-map .maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
    map.addSource('sub', { type: 'geojson', data: geo, promoteId: 'n' });
    map.addSource('link', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'sub-f', type: 'fill', source: 'sub', paint: { 'fill-color': ['coalesce', ['get', 'c'], FAR], 'fill-opacity': ['coalesce', ['get', 'o'], 0.15] } });
    map.addLayer({ id: 'sub-l', type: 'line', source: 'sub', paint: { 'line-color': '#fff', 'line-width': 0.6 } });
    map.addLayer({ id: 'sub-hot', type: 'line', source: 'sub', paint: { 'line-color': '#16302c', 'line-width': ['case', ['boolean', ['feature-state', 'hot'], false], 3, 0] } });
    map.addLayer({ id: 'link', type: 'line', source: 'link', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#d1453b', 'line-width': 3, 'line-dasharray': [1.5, 1.5] } });
    // One tap: in pick mode it sets the place; otherwise it shows that suburb's time, with a link and "go here".
    map.on('click', (e) => {
      const at = [e.lngLat.lat, e.lngLat.lng];
      if (picking) { choose({ at, name: '' }).then(() => named(at)); return; }
      const f = map.queryRenderedFeatures(e.point, { layers: ['sub-f'] })[0];
      const id = f && byName.get(f.properties.n.toLowerCase()), x = id && times.get(id), name = id ? names.get(id)[0] : '';
      popup?.remove();
      popup = new ml.Popup({ maxWidth: '280px', className: 'cmx-pop' }).setLngLat(e.lngLat).setHTML(
        (id ? `<b>${esc(name)}</b>${dest ? `<p>${esc(x && x.min <= 150 ? fill(W.popMin, { n: x.min, t: x.leave }) : W.popNone)}</p>${x ? `<p class="mut">${esc(how(x))}</p>` : ''}` : ''}<a href="${base}/vic/${id}/">${esc(fill(W.popOpen, { name }))} →</a>` : '')
        + `<button type="button" data-go="${at.map((v) => v.toFixed(5)).join(',')}" data-n="${esc(name)}">${esc(W.popGo)}</button>`).addTo(map);
    });
    map.on('mousemove', 'sub-f', (e) => { if (!picking) map.getCanvas().style.cursor = 'pointer'; const id = byName.get(e.features[0].properties.n.toLowerCase()); if (id && times.get(id)?.min <= limit) hover(id); else hover(null); });
    map.on('mouseleave', 'sub-f', () => { if (!picking) map.getCanvas().style.cursor = ''; hover(null); });
    paint(); drawDest(true);
  });
}

startPreview(redrawMosaic);
startMosaic();
key(); limits();
Promise.all([
  fetch('/commute-vic.json').then((r) => r.json()),
  fetch('/suburbs/vic/index.json').then((r) => r.json()),
  fetch('/areas.geojson').then((r) => r.json()).catch(() => null),
]).then(async ([d, idx, g]) => {
  data = d;
  for (const r of idx.suburbs || []) { const id = r[0].split('/')[1]; names.set(id, [r[1], r[2] || '']); byName.set(String(r[1]).toLowerCase(), id); }
  geo = g && { type: 'FeatureCollection', features: g.features.filter((f) => f.properties.st === 'VIC') };
  $('#cmx-common').insertAdjacentHTML('beforeend', d.dests.map((x) => `<option value="${x.id}">${esc(zh ? x.zh : x.en)}</option>`).join(''));
  const at = q.get('at')?.split(',').map(Number);
  let saved = null; try { saved = JSON.parse(read('cm-at')); } catch { /* bad value */ }
  const id = destFrom(location.search, q.get('at') ? null : read('cm-dest'), d.dests.map((x) => x.id));
  if (at?.length === 2 && at.every(Number.isFinite)) await choose({ at, name: q.get('n') || '' }, { save: false });
  else if (id) await choose({ id }, { save: false });
  else if (saved?.at) await choose(saved, { save: false });
  else results();
  if (window.maplibregl) startMap(); else addEventListener('load', startMap, { once: true });
}).catch(() => { $('#cmp-res').textContent = W.fail; });
