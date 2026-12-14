// "Check this spot" on a suburb page's map: what the planning map says at one point, and the nearest stops,
// school and emergency department to it. Pure; public/suburb/page.js asks Vicmap Planning and draws the panel.

/** Vicmap Planning GetFeatureInfo URL for one point (EPSG:4326, a 1 m-ish box around it). */
export function spotUrl(layer, [lat, lng]) {
  const d = 0.00005, b = [lng - d, lat - d, lng + d, lat + d].map((v) => +v.toFixed(6)).join(',');
  return 'https://opendata.maps.vic.gov.au/geoserver/wms?service=WMS&version=1.1.1&request=GetFeatureInfo&srs=EPSG:4326'
    + `&width=11&height=11&x=5&y=5&info_format=application/json&feature_count=50&layers=open-data-platform:${layer}&query_layers=open-data-platform:${layer}&bbox=${b}`;
}

const FLOOD = ['LSIO', 'FO', 'SBO'];
// Zone code prefix -> plain kind, for the zone line. Longest prefixes first.
const ZONES = [['NRZ', 'res'], ['GRZ', 'res'], ['RGZ', 'res'], ['LDRZ', 'res'], ['MUZ', 'mixed'], ['TZ', 'res'], ['ACZ', 'centre'], ['C1Z', 'shops'], ['C2Z', 'shops'], ['C3Z', 'shops'],
  ['IN1Z', 'industry'], ['IN2Z', 'industry'], ['IN3Z', 'industry'], ['PPRZ', 'park'], ['PCRZ', 'park'], ['PUZ', 'public'], ['RDZ', 'road'], ['UFZ', 'floodway'], ['FZ', 'farm'],
  ['RLZ', 'rural'], ['RCZ', 'rural'], ['GWZ', 'green'], ['CDZ', 'plan'], ['DZ', 'plan'], ['SUZ', 'special'], ['CCZ', 'city'], ['PZ', 'port'], ['UGZ', 'growth']];

/** Overlays [{scheme_code, zone_code}], zones [{zone_code}], bushfire features -> the answers for this spot. */
export function spotAnswers(overlays, zones, bpa) {
  const ov = (overlays || []).map((p) => p.scheme_code || '');
  const zc = (zones || []).map((p) => p.zone_code || '');
  const flood = [...new Set(ov.filter((s) => FLOOD.includes(s)))];
  if (zc.some((z) => /^UFZ/.test(z))) flood.push('UFZ');
  const zone = zc[0] || null, kind = zone ? (ZONES.find(([p]) => zone.startsWith(p))?.[1] || 'other') : null;
  return {
    flood: overlays == null ? null : flood,
    bushfire: bpa == null ? null : bpa.length > 0,
    heritage: overlays == null ? null : ov.includes('HO'),
    landslip: overlays == null ? null : ov.includes('EMO'),
    airport: overlays == null ? null : ov.some((s) => s === 'MAEO' || s === 'AEO'),
    zone, kind,
  };
}

/** Straight-line km between [lat, lng] points. */
export function km(a, b) {
  const R = 6371, r = Math.PI / 180, dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Walking minutes for a straight line: 4.8 km/h along streets 1.3x longer. */
export const walkMin = (d) => Math.max(1, Math.round((d * 1.3) / 4.8 * 60));

/** The `n` nearest of items (each with at: [lat, lng]) to a point, with km. */
export function nearest(items, at, n = 1) {
  return items.filter((x) => x?.at).map((x) => ({ ...x, km: km(at, x.at) })).sort((a, b) => a.km - b.km).slice(0, n);
}
