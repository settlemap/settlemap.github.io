// The price markers shared by /fuel/ and the home map: each station is a tag with its price; where tags would
// overlap the cheapest wins and the rest stay dots until you zoom in. Close up the tag also names the brand.
import { tagBrand } from './fuel.js';

export const COLOURS = { 0: '#64716d', 1: '#1a7f4b', 2: '#b07400', 3: '#c0261b' };
const col = ['match', ['get', 'b'], 0, COLOURS[0], 1, COLOURS[1], 3, COLOURS[3], COLOURS[2]];

/** rows from rank() (cheapest first), band from thirds(), none from unpriced() (grey, last) -> GeoJSON for the source. */
export const features = (rows, band, none = []) => ({ type: 'FeatureCollection', features: [...rows, ...none].filter((r) => r.at).map((r, i) => ({ type: 'Feature',
  properties: { id: r.id, p: r.price == null ? '–' : r.price.toFixed(1), n: tagBrand(r.b), b: r.price == null ? 0 : band(r.price), o: i }, geometry: { type: 'Point', coordinates: [r.at[1], r.at[0]] } })) });

// A rounded tag with a white edge, stretched to fit each price.
const METAL = { 1: ['#fff0a8', '#e0a100'], 2: ['#ffffff', '#98a3ad'], 3: ['#f3c199', '#a85f27'] };
// The same tag with a thick gold, silver or bronze edge.
function medalPill(fill, m) {
  const c = document.createElement('canvas'); c.width = 68; c.height = 58; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 58);
  g.addColorStop(0, METAL[m][0]); g.addColorStop(1, METAL[m][1]);
  x.beginPath(); x.roundRect(1, 1, 66, 56, 17); x.fillStyle = '#16302c'; x.fill();
  x.beginPath(); x.roundRect(2.5, 2.5, 63, 53, 16); x.fillStyle = g; x.fill();
  x.beginPath(); x.roundRect(11, 11, 46, 36, 9); x.fillStyle = fill; x.fill();
  return x.getImageData(0, 0, 68, 58);
}
function pill(fill) {
  const c = document.createElement('canvas'); c.width = 52; c.height = 42; const x = c.getContext('2d');
  x.beginPath(); x.roundRect(2, 2, 48, 38, 13); x.fillStyle = fill; x.fill(); x.lineWidth = 3; x.strokeStyle = '#fff'; x.stroke();
  return x.getImageData(0, 0, 52, 42);
}

export const LAYERS = ['fu-dot', 'fu-sel', 'fu-tag', 'fu-top'];
/** Adds source 'fu' and its layers; onPick(id) when a station is clicked. */
export function addFuelLayers(map, onPick) {
  map.addSource('fu', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  for (const k of [0, 1, 2, 3]) map.addImage(`fu-pill${k}`, pill(COLOURS[k]), { pixelRatio: 2, stretchX: [[24, 28]], stretchY: [[20, 22]], content: [14, 9, 38, 35] });
  map.addLayer({ id: 'fu-dot', type: 'circle', source: 'fu', layout: { 'circle-sort-key': ['-', 0, ['get', 'o']] }, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 2.5, 10, 4.5, 14, 6], 'circle-color': col, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.2 } });
  map.addLayer({ id: 'fu-sel', type: 'circle', source: 'fu', filter: ['==', ['get', 'id'], ''], paint: { 'circle-radius': 11, 'circle-color': col, 'circle-stroke-color': '#16302c', 'circle-stroke-width': 3 } });
  map.addLayer({ id: 'fu-tag', type: 'symbol', source: 'fu', minzoom: 7, layout: { 'icon-image': ['concat', 'fu-pill', ['get', 'b']], 'icon-text-fit': 'both', 'text-field': ['step', ['zoom'], ['get', 'p'], 11, ['case', ['==', ['get', 'n'], ''], ['get', 'p'], ['format', ['get', 'n'], { 'font-scale': 0.78 }, '\n', {}, ['get', 'p'], {}]]], 'text-line-height': 1.1, 'text-size': ['interpolate', ['linear'], ['zoom'], 8, 11, 12, 13], 'text-font': ['Noto Sans Bold'], 'symbol-sort-key': ['get', 'o'], 'icon-padding': 1, 'text-padding': 1 }, paint: { 'text-color': '#fff' } });
  // The cheapest three: bigger, medal-edged, drawn at every zoom and placed before any other tag. Close together
  // they stack above and below, never sideways: that would look like another town.
  map.addSource('fu-top', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  for (const b of [1, 2, 3]) for (const m of [1, 2, 3]) map.addImage(`fu-top${b}${m}`, medalPill(COLOURS[b], m), { pixelRatio: 2, stretchX: [[32, 36]], stretchY: [[28, 30]], content: [19, 17, 49, 43] });
  map.addLayer({ id: 'fu-top', type: 'symbol', source: 'fu-top', layout: { 'icon-image': ['concat', 'fu-top', ['get', 'b'], ['get', 'm']], 'icon-text-fit': 'both', 'symbol-sort-key': ['get', 'm'],
    'text-field': ['format', ['concat', ['get', 'm'], ['case', ['==', ['get', 'n'], ''], '', ['concat', ' · ', ['get', 'n']]]], { 'font-scale': 0.75 }, '\n', {}, ['get', 'p'], {}],
    'text-variable-anchor-offset': ['center', [0, 0], 'bottom', [0, -2.3], 'top', [0, 2.3], 'bottom', [0, -2.9], 'top', [0, 2.9]], 'text-justify': 'center',
    'text-size': ['interpolate', ['linear'], ['zoom'], 6, 13, 12, 17], 'text-line-height': 1.1, 'text-font': ['Noto Sans Bold'], 'icon-padding': 1, 'text-padding': 1 }, paint: { 'text-color': '#fff' } });
  for (const id of ['fu-dot', 'fu-tag', 'fu-top']) {
    map.on('click', id, (e) => onPick(e.features[0].properties.id));
    map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; }); map.on('mouseleave', id, () => { map.getCanvas().style.cursor = ''; });
  }
}

/** Puts the medals on the map: top from podium(), rows the list it came from. */
export function showTop(map, rows, top, band) {
  map.getSource('fu-top').setData({ type: 'FeatureCollection', features: rows.filter((r) => top.has(r.id) && r.at).map((r) => ({ type: 'Feature',
    properties: { id: r.id, p: r.price.toFixed(1), n: tagBrand(r.b), b: band(r.price), m: top.get(r.id) }, geometry: { type: 'Point', coordinates: [r.at[1], r.at[0]] } })) });
  map.setFilter('fu-tag', ['!', ['in', ['get', 'id'], ['literal', [...top.keys()]]]]);
}

/** Where a line from (x2, y2) should stop at a station so it does not cross the price: the edge of its tag, or its dot. Page pixels. */
export function tagEdge(map, r, x2, y2) {
  const box = map.getContainer().getBoundingClientRect(), q = map.project([r.at[1], r.at[0]]), x = box.left + q.x, y = box.top + q.y;
  const hit = map.queryRenderedFeatures([q.x, q.y], { layers: ['fu-tag', 'fu-top'] }).find((f) => f.properties.id === r.id), shown = !!hit, big = hit?.layer.id === 'fu-top';
  const n = big || map.getZoom() >= 11 ? tagBrand(r.b) : '', w = big ? Math.max(30, (n.length + 4) * 3.5 + 12) : shown ? Math.max(22, n.length * 3 + 8) : 6, h = big ? 25 : shown ? (n ? 17 : 11) : 6;
  const dx = x2 - x, dy = y2 - y, k = Math.min(1, w / (Math.abs(dx) || 1e-6), h / (Math.abs(dy) || 1e-6));
  return { x: x + dx * k, y: y + dy * k, in: q.x >= 0 && q.y >= 0 && q.x <= box.width && q.y <= box.height };
}
