// The price markers shared by /fuel/ and the home map: each station is a tag with its price; where tags would
// overlap the cheapest wins and the rest stay dots until you zoom in. Close up the tag also names the brand.
import { tagBrand } from './fuel.js';

export const COLOURS = { 0: '#64716d', 1: '#1a7f4b', 2: '#b07400', 3: '#c0261b' };
const col = ['match', ['get', 'b'], 0, COLOURS[0], 1, COLOURS[1], 3, COLOURS[3], COLOURS[2]];

/** rows from rank() (cheapest first), band from thirds(), none from unpriced() (grey, last) -> GeoJSON for the source. */
export const features = (rows, band, none = []) => ({ type: 'FeatureCollection', features: [...rows, ...none].filter((r) => r.at).map((r, i) => ({ type: 'Feature',
  properties: { id: r.id, p: r.price == null ? '–' : r.price.toFixed(1), n: tagBrand(r.b), b: r.price == null ? 0 : band(r.price), o: i }, geometry: { type: 'Point', coordinates: [r.at[1], r.at[0]] } })) });

// A rounded tag with a white edge, stretched to fit each price.
function pill(fill) {
  const c = document.createElement('canvas'); c.width = 52; c.height = 42; const x = c.getContext('2d');
  x.beginPath(); x.roundRect(2, 2, 48, 38, 13); x.fillStyle = fill; x.fill(); x.lineWidth = 3; x.strokeStyle = '#fff'; x.stroke();
  return x.getImageData(0, 0, 52, 42);
}

export const LAYERS = ['fu-dot', 'fu-sel', 'fu-tag'];
/** Adds source 'fu' and its layers; onPick(id) when a station is clicked. */
export function addFuelLayers(map, onPick) {
  map.addSource('fu', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  for (const k of [0, 1, 2, 3]) map.addImage(`fu-pill${k}`, pill(COLOURS[k]), { pixelRatio: 2, stretchX: [[24, 28]], stretchY: [[20, 22]], content: [14, 9, 38, 35] });
  map.addLayer({ id: 'fu-dot', type: 'circle', source: 'fu', layout: { 'circle-sort-key': ['-', 0, ['get', 'o']] }, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 2.5, 10, 4.5, 14, 6], 'circle-color': col, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.2 } });
  map.addLayer({ id: 'fu-sel', type: 'circle', source: 'fu', filter: ['==', ['get', 'id'], ''], paint: { 'circle-radius': 11, 'circle-color': col, 'circle-stroke-color': '#16302c', 'circle-stroke-width': 3 } });
  map.addLayer({ id: 'fu-tag', type: 'symbol', source: 'fu', minzoom: 7, layout: { 'icon-image': ['concat', 'fu-pill', ['get', 'b']], 'icon-text-fit': 'both', 'text-field': ['step', ['zoom'], ['get', 'p'], 11, ['case', ['==', ['get', 'n'], ''], ['get', 'p'], ['format', ['get', 'n'], { 'font-scale': 0.78 }, '\n', {}, ['get', 'p'], {}]]], 'text-line-height': 1.1, 'text-size': ['interpolate', ['linear'], ['zoom'], 8, 11, 12, 13], 'text-font': ['Noto Sans Bold'], 'symbol-sort-key': ['get', 'o'], 'icon-padding': 1, 'text-padding': 1 }, paint: { 'text-color': '#fff' } });
  for (const id of ['fu-dot', 'fu-tag']) {
    map.on('click', id, (e) => onPick(e.features[0].properties.id));
    map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; }); map.on('mouseleave', id, () => { map.getCanvas().style.cursor = ''; });
  }
}
