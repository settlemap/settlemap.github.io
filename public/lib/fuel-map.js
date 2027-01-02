// The price markers shared by /fuel/ and the home map: each station is a tag with its price; where tags would
// overlap the cheapest wins and the rest stay dots until you zoom in. Close up the tag also names the brand.
import { tagBrand } from './fuel.js';

export const COLOURS = { 0: '#64716d', 1: '#1a7f4b', 2: '#b07400', 3: '#c0261b' };
const col = ['match', ['get', 'b'], 0, COLOURS[0], 1, COLOURS[1], 3, COLOURS[3], COLOURS[2]];

/** rows from rank() (cheapest first), band from thirds(), none from unpriced() (grey, last) -> GeoJSON for the source. */
export const features = (rows, band, none = []) => ({ type: 'FeatureCollection', features: [...rows, ...none].filter((r) => r.at).map((r, i) => ({ type: 'Feature',
  properties: { id: r.id, p: r.price == null ? '–' : r.price.toFixed(1), n: tagBrand(r.b), b: r.price == null ? 0 : band(r.price), o: i }, geometry: { type: 'Point', coordinates: [r.at[1], r.at[0]] } })) });

// A rounded tag, drawn at twice its size and stretched to fit each price: outer edge, inner edge, fill.
const METAL = { 1: ['#ffe67a', '#d99a00'], 2: ['#ffffff', '#8f9ba6'], 3: ['#f5bd8e', '#a3581f'] };
function pill(fill, edge, line) {
  const c = document.createElement('canvas'); c.width = 56; c.height = 46; const x = c.getContext('2d'), box = (d, r, f) => { x.beginPath(); x.roundRect(d, d, 56 - 2 * d, 46 - 2 * d, r); x.fillStyle = f; x.fill(); };
  const g = x.createLinearGradient(0, 0, 0, 46); g.addColorStop(0, edge[0]); g.addColorStop(1, edge[1]);
  box(1, 15, line); box(2, 14, g); box(8, 9, fill);
  return x.getImageData(0, 0, 56, 46);
}
export const LAYERS = ['fu-dot', 'fu-sel', 'fu-tag', 'fu-top', 'fu-hov'];
const HIT = ['fu-hov', 'fu-top', 'fu-tag', 'fu-dot'], font = ['Noto Sans Bold'], empty = { type: 'FeatureCollection', features: [] };
/** Adds the sources and layers; onPick(id) when a station is clicked, onHover(id or '') as the pointer moves over them. */
export function addFuelLayers(map, onPick, onHover) {
  for (const id of ['fu', 'fu-top', 'fu-hov']) map.addSource(id, { type: 'geojson', data: empty });
  const img = (id, ...a) => map.addImage(id, pill(...a), { pixelRatio: 2, stretchX: [[26, 30]], stretchY: [[22, 24]], content: [14, 11, 42, 36] });
  for (const k of [0, 1, 2, 3]) {
    img(`fu-pill${k}`, COLOURS[k], [COLOURS[k], COLOURS[k]], '#fff'); img(`fu-hov${k}0`, COLOURS[k], ['#fff', '#fff'], '#16302c');
    if (k) for (const m of [1, 2, 3]) { img(`fu-top${k}${m}`, COLOURS[k], METAL[m], '#3b3524'); img(`fu-hov${k}${m}`, COLOURS[k], METAL[m], '#16302c'); }
  }
  const fade = { 'icon-opacity-transition': { duration: 150 }, 'text-opacity-transition': { duration: 150 } };
  map.addLayer({ id: 'fu-dot', type: 'circle', source: 'fu', layout: { 'circle-sort-key': ['-', 0, ['get', 'o']] }, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 2.5, 10, 4.5, 14, 6], 'circle-color': col, 'circle-stroke-color': '#fff', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 10, 1.2], 'circle-opacity-transition': { duration: 150 }, 'circle-stroke-opacity-transition': { duration: 150 } } });
  map.addLayer({ id: 'fu-sel', type: 'circle', source: 'fu', filter: ['==', ['get', 'id'], ''], paint: { 'circle-radius': 11, 'circle-color': col, 'circle-stroke-color': '#16302c', 'circle-stroke-width': 3 } });
  const named = ['format', ['get', 'n'], { 'font-scale': 0.78 }, '\n', {}, ['get', 'p'], {}];
  map.addLayer({ id: 'fu-tag', type: 'symbol', source: 'fu', minzoom: 7, layout: { 'icon-image': ['concat', 'fu-pill', ['get', 'b']], 'icon-text-fit': 'both', 'text-field': ['step', ['zoom'], ['get', 'p'], 11, ['case', ['==', ['get', 'n'], ''], ['get', 'p'], named]], 'text-line-height': 1.1, 'text-size': ['interpolate', ['linear'], ['zoom'], 8, 11, 12, 13], 'text-font': font, 'symbol-sort-key': ['get', 'o'], 'icon-padding': 1, 'text-padding': 1 }, paint: { 'text-color': '#fff', ...fade } });
  // The cheapest three: a medal edge, drawn at every zoom and placed before any other tag. Zoomed out they are just
  // "1 · 176.5", so they cover little of the map. Close together they stack above and below, never sideways: that
  // would look like another town.
  const top = ['format', ['concat', ['get', 'm'], ['case', ['==', ['get', 'n'], ''], '', ['concat', ' · ', ['get', 'n']]]], { 'font-scale': 0.78 }, '\n', {}, ['get', 'p'], {}];
  map.addLayer({ id: 'fu-top', type: 'symbol', source: 'fu-top', layout: { 'icon-image': ['concat', 'fu-top', ['get', 'b'], ['get', 'm']], 'icon-text-fit': 'both', 'symbol-sort-key': ['get', 'm'],
    'text-field': ['step', ['zoom'], ['concat', ['get', 'm'], ' · ', ['get', 'p']], 10, top], 'text-justify': 'center',
    'text-variable-anchor-offset': ['center', [0, 0], 'bottom', [0, -1.6], 'top', [0, 1.6], 'bottom', [0, -2.2], 'top', [0, 2.2]],
    'text-size': ['interpolate', ['linear'], ['zoom'], 6, 12.5, 12, 14.5], 'text-line-height': 1.1, 'text-font': font, 'icon-padding': 1, 'text-padding': 1 }, paint: { 'text-color': '#fff', ...fade } });
  // The station under the pointer, always named and on top, without pushing any other tag aside.
  map.addLayer({ id: 'fu-hov', type: 'symbol', source: 'fu-hov', layout: { 'icon-image': ['concat', 'fu-hov', ['get', 'b'], ['get', 'm']], 'icon-text-fit': 'both',
    'text-field': ['case', ['>', ['get', 'm'], 0], top, ['==', ['get', 'n'], ''], ['get', 'p'], named],
    'text-size': 14.5, 'text-line-height': 1.1, 'text-font': font, 'icon-allow-overlap': true, 'text-allow-overlap': true, 'icon-ignore-placement': true, 'text-ignore-placement': true }, paint: { 'text-color': '#fff' } });
  const at = (p, r) => map.queryRenderedFeatures([[p.x - r, p.y - r], [p.x + r, p.y + r]], { layers: HIT }).sort((a, b) => HIT.indexOf(a.layer.id) - HIT.indexOf(b.layer.id))[0]?.properties.id || '';
  const mouse = matchMedia('(hover: hover)').matches; let last = '';
  map.on('click', (e) => { const id = at(e.point, mouse ? 2 : 8); if (id) onPick(id); });
  if (!mouse) return;
  const over = (id) => { if (id === last) return; last = id; map.getCanvas().style.cursor = id ? 'pointer' : ''; onHover?.(id); };
  map.on('mousemove', (e) => { if (!e.originalEvent.buttons && map.getLayoutProperty('fu-dot', 'visibility') !== 'none') over(at(e.point, 3)); });
  map.on('mouseout', () => over(''));
}

const hov = new WeakMap();
/** Brings one station forward and lets the rest step back; r null puts everything back. b: its colour, m: its medal or 0. */
export function hoverTag(map, r, b = 0, m = 0, price = null) {
  if (!map.getSource('fu-hov')) return;
  const key = r?.at ? `${r.id}|${price}|${m}` : ''; if ((hov.get(map) || '') === key) return; hov.set(map, key);
  map.getSource('fu-hov').setData(key ? { type: 'Feature', properties: { id: r.id, p: price == null ? '–' : price.toFixed(1), n: tagBrand(r.b), b, m }, geometry: { type: 'Point', coordinates: [r.at[1], r.at[0]] } } : empty);
  for (const id of ['fu-tag', 'fu-top']) for (const k of ['icon-opacity', 'text-opacity']) map.setPaintProperty(id, k, key ? 0.7 : 1);
  for (const k of ['circle-opacity', 'circle-stroke-opacity']) map.setPaintProperty('fu-dot', k, key ? 0.35 : 1);
}

/** Puts the medals on the map: top from podium(), rows the list it came from. */
export function showTop(map, rows, top, band) {
  map.getSource('fu-top').setData({ type: 'FeatureCollection', features: rows.filter((r) => top.has(r.id) && r.at).map((r) => ({ type: 'Feature',
    properties: { id: r.id, p: r.price.toFixed(1), n: tagBrand(r.b), b: band(r.price), m: top.get(r.id) }, geometry: { type: 'Point', coordinates: [r.at[1], r.at[0]] } })) });
  map.setFilter('fu-tag', ['!', ['in', ['get', 'id'], ['literal', [...top.keys()]]]]);
}

/** Where a line from (x2, y2) should stop so it does not cross the hovered station's price: the edge of its tag. Page pixels. */
export function tagEdge(map, r, x2, y2, medal = 0) {
  const box = map.getContainer().getBoundingClientRect(), q = map.project([r.at[1], r.at[0]]), x = box.left + q.x, y = box.top + q.y, n = tagBrand(r.b).length + (medal ? 4 : 0);
  const dx = x2 - x, dy = y2 - y, k = Math.min(1, Math.max(25, n * 3.2 + 9) / (Math.abs(dx) || 1e-6), (n ? 21 : 13) / (Math.abs(dy) || 1e-6));
  return { x: x + dx * k, y: y + dy * k, in: q.x >= 0 && q.y >= 0 && q.x <= box.width && q.y <= box.height };
}
