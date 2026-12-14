// /commute/: step 1 picks a place, step 2 a time limit; the list (shortest first) and the map follow.
// The choice lives in the address (?to=monash&in=45) so it can be shared, and is remembered for suburb pages.
import { T } from './i18n.js';
import { LIMITS, COLOURS, FAR, band, within, destFrom } from './lib/commute-map.js';
import { startMosaic, redrawMosaic } from './lib/mosaic.js';
import { startPreview } from './lib/preview.js';

const zh = location.pathname.startsWith('/zh/'), W = T[zh ? 'zh-Hans' : 'en'].cmp, base = zh ? '/zh' : '';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const saved = () => { try { return localStorage.getItem('cm-dest'); } catch { return null; } };

let data = null, names = new Map(), geo = null, map = null, dest = null;
let limit = LIMITS.includes(+new URLSearchParams(location.search).get('in')) ? +new URLSearchParams(location.search).get('in') : 45;

function how(x) {
  if (x.kind === 'walk') return W.walk;
  const ride = x.kind === 'train' ? W.line.replace('{r}', x.route) : (x.kind === 'tram' ? W.tram : W.bus).replace('{r}', x.route);
  return x.legs > 1 ? W.first.replace('{r}', ride).replace('{n}', x.legs - 1) : W.direct.replace('{r}', ride);
}

function steps() {
  const ids = data.dests.map((d) => d.id);
  $('#cmp-dests').innerHTML = data.dests.map((d) => `<button type="button" data-to="${d.id}" aria-pressed="${d.id === dest}">${esc(zh ? d.zh : d.en)}</button>`).join('');
  $('#cmp-lims').innerHTML = LIMITS.map((l, i) => `<button type="button" data-in="${l}" aria-pressed="${l === limit}"><i style="background:${COLOURS[i]}"></i>${esc(W.upTo.replace('{n}', l))}</button>`).join('');
  return ids;
}

function results() {
  const col = data.dests.findIndex((d) => d.id === dest);
  if (col < 0) { $('#cmp-res').textContent = W.pick; $('#cmp-list').innerHTML = ''; paint(-1); return; }
  const d = data.dests[col], list = within(data, col, limit, names);
  $('#cmp-res').textContent = W.found.replace('{n}', list.length).replace('{m}', limit).replace('{to}', zh ? d.zh : d.en);
  $('#cmp-list').innerHTML = list.length ? list.map((x) => `<li><a href="${base}/vic/${x.id}/"><i style="background:${COLOURS[band(x.min)]}"></i><span class="cmp-name">${esc(x.name)}<small>${esc(x.postcode)}</small></span>`
    + `<b>${esc(W.min.replace('{n}', x.min))}</b><span class="cmp-how">${esc(W.leave.replace('{t}', x.leave))} · ${esc(how(x))}</span></a></li>`).join('')
    : `<li class="cmp-none">${esc(W.none)}</li>`;
  paint(col);
}

function setUrl() {
  const q = dest ? `?to=${dest}&in=${limit}` : '';
  history.replaceState(null, '', location.pathname + q);
}

// Map: suburb outlines filled by band; suburbs past the limit grey, so the reachable area stands out.
function paint(col) {
  if (!map?.getSource('sub')) return;
  const minOf = new Map(col < 0 ? [] : Object.entries(data.suburbs).map(([id, v]) => [names.get(id)?.[0]?.toLowerCase(), v[col]?.[0] ?? null]));
  for (const f of geo.features) {
    const m = minOf.get(f.properties.n.toLowerCase());
    f.properties.c = m != null && m <= limit ? COLOURS[band(m)] : FAR;
    f.properties.o = m != null && m <= limit ? 0.62 : 0.18;
  }
  map.getSource('sub').setData(geo);
  if (col >= 0) { const at = DEST_AT[data.dests[col].id]; if (at) map.easeTo({ center: [at[1], at[0]], zoom: limit <= 30 ? 10.6 : limit <= 60 ? 9.8 : 9.2, duration: 700 }); }
}
let DEST_AT = {};

function key() {
  $('#cmp-key').innerHTML = LIMITS.map((l, i) => `<span><i style="background:${COLOURS[i]}"></i>${esc(i ? W.band.replace('{a}', LIMITS[i - 1]).replace('{b}', l) : W.upTo.replace('{n}', l))}</span>`).join('')
    + `<span><i style="background:${FAR}"></i>${esc(W.longer)}</span>`;
}

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-to]');
  if (t) { dest = t.dataset.to; try { localStorage.setItem('cm-dest', dest); } catch { /* private mode */ } steps(); results(); setUrl(); $('#cmp-s2').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }); return; }
  const l = e.target.closest('[data-in]');
  if (l) { limit = +l.dataset.in; steps(); results(); setUrl(); }
});

function startMap() {
  const ml = window.maplibregl; if (!ml || !geo) return;
  map = new ml.Map({ container: 'cmp-map', style: 'https://tiles.openfreemap.org/styles/positron', center: [144.96, -37.81], zoom: 9.4, attributionControl: { compact: true }, cooperativeGestures: true });
  window.__map = map;
  map.on('load', () => {
    // The compact credit opens itself on load; close it so it does not cover the map on phones.
    document.querySelector('#cmp-map .maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
    map.addSource('sub', { type: 'geojson', data: geo });
    map.addLayer({ id: 'sub-f', type: 'fill', source: 'sub', paint: { 'fill-color': ['coalesce', ['get', 'c'], FAR], 'fill-opacity': ['coalesce', ['get', 'o'], 0.15] } });
    map.addLayer({ id: 'sub-l', type: 'line', source: 'sub', paint: { 'line-color': '#fff', 'line-width': 0.6 } });
    map.addSource('dst', { type: 'geojson', data: { type: 'FeatureCollection', features: data.dests.filter((d) => DEST_AT[d.id]).map((d) => ({ type: 'Feature', properties: { id: d.id, n: zh ? d.zh : d.en }, geometry: { type: 'Point', coordinates: [DEST_AT[d.id][1], DEST_AT[d.id][0]] } })) } });
    map.addLayer({ id: 'dst', type: 'circle', source: 'dst', paint: { 'circle-radius': ['case', ['==', ['get', 'id'], dest || ''], 9, 5], 'circle-color': '#16302c', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
    map.on('click', 'sub-f', (e) => { const n = e.features[0].properties.n; const id = [...names].find(([, v]) => v[0].toLowerCase() === n.toLowerCase())?.[0]; if (id) location.href = `${base}/vic/${id}/`; });
    map.on('mouseenter', 'sub-f', () => { map.getCanvas().style.cursor = 'pointer'; }); map.on('mouseleave', 'sub-f', () => { map.getCanvas().style.cursor = ''; });
    results();
  });
}

startPreview(redrawMosaic);
startMosaic();
key();
Promise.all([
  fetch('/commute-vic.json').then((r) => r.json()),
  fetch('/suburbs/vic/index.json').then((r) => r.json()),
  fetch('/areas.geojson').then((r) => r.json()).catch(() => null),
]).then(([d, idx, g]) => {
  data = d;
  for (const r of idx.suburbs || []) names.set(r[0].split('/')[1], [r[1], r[2] || '']);
  DEST_AT = Object.fromEntries(d.dests.map((x) => [x.id, x.at]));
  geo = g && { type: 'FeatureCollection', features: g.features.filter((f) => f.properties.st === 'VIC') };
  const ids = data.dests.map((x) => x.id);
  dest = destFrom(location.search, saved(), ids);
  steps(); results();
  if (window.maplibregl) startMap(); else addEventListener('load', startMap, { once: true });
}).catch(() => { $('#cmp-res').textContent = W.fail; });
