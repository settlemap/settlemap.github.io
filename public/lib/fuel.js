// Fuel prices (Servo Saver): filtering, ranking and summing up stations. Pure; used by the fuel page, the suburb
// pages, My place, the home map and scripts/fuel-vic.mjs.
// A station row: { id, n: name, b: brand, a: address, at: [lat, lng], p: { U91: 185.9 }, u: { U91: ISO time } }.
import { km } from './spot.js';

/** The fuels a driver picks between, in the order shown. The feed has a few more (B20, LNG, CNG, E85), rarely sold. */
export const TYPES = ['U91', 'E10', 'P95', 'P98', 'DSL', 'PDSL', 'LPG'];

/** Fuels at least `min` stations have a price for. */
export const typesIn = (stations, min = 1) => TYPES.filter((t) => stations.filter((s) => s.p[t] != null).length >= min);

export const median = (vals) => {
  const v = vals.filter((x) => typeof x === 'number').sort((a, b) => a - b), m = v.length >> 1;
  return !v.length ? null : v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) * 5) / 10;
};

// box: [west, south, east, north], the part of the map on screen.
const fits = (s, d, { at, within, box, brand }) => !(brand && s.b !== brand) && !(at && within && (d == null || d > within))
  && !(box && !(s.at && s.at[1] >= box[0] && s.at[1] <= box[2] && s.at[0] >= box[1] && s.at[0] <= box[3]));

/** Stations that report no price for any fuel, under the same filters; nearer first, then by name. */
export function unpriced(stations, { at = null, within = 0, box = null, brand = '' } = {}) {
  return stations.filter((s) => !Object.keys(s.p).length).map((s) => ({ ...s, km: at && s.at ? km(at, s.at) : null }))
    .filter((s) => fits(s, s.km, { at, within, box, brand })).sort((a, b) => (a.km ?? 0) - (b.km ?? 0) || a.n.localeCompare(b.n));
}

/** Stations selling `type`, each with price and km from `at`, filtered by distance and brand. Same price: nearer first. */
export function rank(stations, { type = 'U91', at = null, within = 0, box = null, brand = '', sort = 'price' } = {}) {
  const out = [];
  for (const s of stations) {
    const price = s.p[type];
    if (price == null) continue;
    const d = at && s.at ? km(at, s.at) : null;
    if (!fits(s, d, { at, within, box, brand })) continue;
    out.push({ ...s, price, km: d });
  }
  const byKm = (a, b) => (a.km ?? Infinity) - (b.km ?? Infinity) || 0, byP = (a, b) => a.price - b.price, byN = (a, b) => a.n.localeCompare(b.n);
  return out.sort(sort === 'km' && at ? (a, b) => byKm(a, b) || byP(a, b) || byN(a, b) : (a, b) => byP(a, b) || (at ? byKm(a, b) : 0) || byN(a, b));
}

/** Lowest, middle and highest price of a ranked list, and what the lowest saves on a tank against the middle. */
export function summary(rows, litres = 50) {
  if (!rows.length) return null;
  const v = rows.map((r) => r.price), low = Math.min(...v), mid = median(v);
  return { n: v.length, low, mid, high: Math.max(...v), save: Math.round((mid - low) * litres) / 100 };
}

/** 1 = among the cheapest third of the stations shown, 3 = the dearest third. All the same price: everything 2. */
export function thirds(rows) {
  const v = rows.map((r) => r.price).sort((a, b) => a - b);
  if (!v.length || v[0] === v[v.length - 1]) return () => 2;
  const a = v[Math.floor((v.length - 1) / 3)], b = v[Math.floor(((v.length - 1) * 2) / 3)];
  return (p) => (p <= a ? 1 : p <= b ? 2 : 3);
}

/** Brands by their middle price, cheapest first; brands with fewer than `min` stations in the list are left out. */
export function brands(rows, min = 3) {
  const by = new Map();
  for (const r of rows) if (r.b) by.set(r.b, [...(by.get(r.b) || []), r.price]);
  return [...by].filter(([, v]) => v.length >= min).map(([name, v]) => ({ name, n: v.length, mid: median(v), low: Math.min(...v) }))
    .sort((a, b) => a.mid - b.mid || b.n - a.n);
}

/** The nearest useful list: within 5 km, or 15, or 40 where stations are few. { rows, within }. */
export function nearby(stations, at, type, want = 3) {
  for (const within of [5, 15, 40]) { const rows = rank(stations, { type, at, within }); if (rows.length >= want || within === 40) return { rows, within }; }
}

/** A brand short enough for a price tag: "Apco Service Stations" -> "Apco". Independents have no brand to show. */
export function tagBrand(b) {
  if (!b || /^independent$/i.test(b)) return '';
  if (b.length <= 12) return b;
  const s = b.replace(/(\s+(&|service|stations?|energy|fuels?|petroleum|solutions|group|centre))+$/i, '');
  return s.length <= 14 ? s : s.split(' ')[0].slice(0, 14);
}

/** Address line of a station, led by its brand when the station's own name does not say it. */
export function where(r) {
  const k = (x) => x.toLowerCase().replace(/[^a-z0-9]/g, ''), b = tagBrand(r.b);
  return b && !k(r.n).includes(k(b)) ? `${b} · ${r.a}` : r.a;
}

/** The three cheapest of a ranked list, for the medals: Map id -> 1, 2, 3. None where every station costs the same. */
export function podium(rows) {
  const s = [...rows].sort((a, b) => a.price - b.price), max = s.at(-1)?.price;
  return new Map(s.slice(0, 3).filter((r) => s.length === 1 || r.price < max).map((r, i) => [r.id, i + 1]));
}

/** How the middle price moved against about a week and a month before the newest day: { week, month }, in cents; null while
 *  our record has no day within two days of that date. */
export function change(days, type) {
  const D = 864e5, d = Object.entries(days || {}).filter(([, v]) => v[type]).map(([k, v]) => [Date.parse(k), v[type][1]]).sort((a, b) => a[0] - b[0]), now = d.at(-1);
  const ago = (n) => {
    const t = now && now[0] - n * D, best = now && d.reduce((a, x) => (Math.abs(x[0] - t) < Math.abs(a[0] - t) ? x : a));
    return best && Math.abs(best[0] - t) <= 2 * D ? Math.round((now[1] - best[1]) * 10) / 10 : null;
  };
  return { week: ago(7), month: ago(30) };
}

/** A station's name as shown; the feed's "(Members only)" is translated, since it decides whether you can fill up there. */
export const nameOf = (r, zh) => (zh ? r.n.replace(/\s*-?\s*\(members? only\)/i, '（仅限会员）') : r.n);
