// Commute to any place: the reader's address or map pick goes to the nearest point of a 1 km grid
// (scripts/commute-to.mjs writes /commute-at/index.json and one /commute-at/<n>.json per point). Pure, apart
// from geocode(), which asks OpenStreetMap Nominatim when the reader presses search.

const R = Math.PI / 180;
/** Straight-line km between [lat, lng] points. */
export function km(a, b) {
  const dLa = (b[0] - a[0]) * R, dLo = (b[1] - a[1]) * R;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * R) * Math.cos(b[0] * R) * Math.sin(dLo / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Nearest grid point to `at`: { i, km }, or null when none is within `maxKm` (outside the covered area). */
export function nearestCell(cells, at, maxKm = 2) {
  let best = null;
  cells.forEach((c, i) => { const d = km(c, at); if (!best || d < best.km) best = { i, km: d }; });
  return best && best.km <= maxKm ? best : null;
}

/** "08:21" for minutes before 9:00. */
export const leaveAt = (min, by = 9 * 60) => { const t = by - min; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };

/**
 * One grid point's flat list -> Map suburb id -> { min, leave, kind, route, legs }.
 * flat: [subIndex, minutes, legs, routeIndex, ...]; index: { subs, routes: ['kind|route'] }.
 */
export function decode(flat, index) {
  const out = new Map(), [h, m] = (index.arriveBy || '09:00').split(':').map(Number), by = h * 60 + m;
  for (let i = 0; i + 3 < flat.length; i += 4) {
    const [kind, route] = (index.routes[flat[i + 3]] || 'walk|').split('|');
    out.set(index.subs[flat[i]], { min: flat[i + 1], leave: leaveAt(flat[i + 1], by), kind, route, legs: flat[i + 2] });
  }
  return out;
}

// Addresses always come back in English, as they are on street signs and in PTV: OpenStreetMap's Chinese names
// for suburbs (Kew as 邱) are ones nobody here would recognise.
/** Nominatim search URL for a Victorian place (no autocomplete: one request per press, as its policy asks). */
export function geocodeUrl(q) {
  const lang = 'en';
  const p = new URLSearchParams({ format: 'jsonv2', q, countrycodes: 'au', viewbox: '140.9,-33.9,150.1,-39.3', bounded: '1', limit: '5', addressdetails: '1', 'accept-language': lang });
  return `https://nominatim.openstreetmap.org/search?${p}`;
}

/** Nominatim answer -> [{ name, at: [lat, lng] }]: "10 Station St, Box Hill", or a place name and its suburb. */
export function places(json) {
  const short = (x) => {
    const a = x.address || {}, parts = String(x.display_name || '').split(', ');
    const street = [a.house_number, a.road].filter(Boolean).join(' '), area = a.suburb || a.town || a.city || a.village || parts[1] || '';
    return [...new Set([x.name || street || parts[0], area].filter(Boolean))].join(', ');
  };
  return (Array.isArray(json) ? json : []).map((x) => ({ name: short(x), at: [+x.lat, +x.lon] }))
    .filter((x) => Number.isFinite(x.at[0]) && Number.isFinite(x.at[1]));
}

export async function geocode(q) {
  const r = await fetch(geocodeUrl(q)); if (!r.ok) throw new Error(`geocode ${r.status}`);
  return places(await r.json());
}

/** Nominatim reverse lookup URL: the street address at a tapped point. */
export function reverseUrl(at) {
  const lang = 'en';
  const p = new URLSearchParams({ format: 'jsonv2', lat: at[0].toFixed(6), lon: at[1].toFixed(6), zoom: '18', addressdetails: '1', 'accept-language': lang });
  return `https://nominatim.openstreetmap.org/reverse?${p}`;
}

/** The address at a point, like "10 Station St, Box Hill", or '' when there is none. */
export async function reverse(at) {
  const r = await fetch(reverseUrl(at)); if (!r.ok) return '';
  const j = await r.json(); return j?.error ? '' : places([{ ...j, name: '' }])[0]?.name || '';
}
