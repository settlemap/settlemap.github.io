// Turns the Fair Fuel Open Data API (Servo Saver, Service Victoria) into the small file the site reads, and keeps
// our own record of each day's prices. Prices are passed on exactly as published.
import { createHash } from 'node:crypto';
import { TYPES, median } from '../../public/lib/fuel.js';

// The feed's ids are 44 random characters; ten are enough to tell stations apart and keep the file small.
const short = (id) => createHash('sha1').update(String(id)).digest('hex').slice(0, 10);
const inVic = (la, lo) => la > -39.3 && la < -33.9 && lo > 140.8 && lo < 150.1;
// Placeholder figures (0, 9999) are not prices: such an entry counts as "no price", never as a corrected one.
const real = (p) => typeof p === 'number' && p >= 50 && p <= 500;

export function stations(prices, brands) {
  const names = new Map((brands?.brands || []).map((b) => [String(b.id), b.name]));
  const out = [], seen = new Set();
  for (const d of prices?.fuelPriceDetails || []) {
    const s = d.fuelStation; if (!s?.id || seen.has(s.id)) continue;
    const la = s.location?.latitude, lo = s.location?.longitude, p = {}, u = {};
    for (const f of d.fuelPrices || []) {
      if (!TYPES.includes(f.fuelType) || f.isAvailable === false || !real(f.price)) continue;
      p[f.fuelType] = f.price; u[f.fuelType] = f.updatedAt || d.updatedAt || null;
    }
    // A station with no price at all stays, with an empty p (Costco on days it reports none): the pages say so.
    seen.add(s.id);
    out.push({ id: short(s.id), n: (s.name || '').trim(), b: names.get(String(s.brandId)) || '', a: (s.address || '').replace(/\s+/g, ' ').trim(),
      at: typeof la === 'number' && typeof lo === 'number' && inVic(la, lo) ? [Math.round(la * 1e5) / 1e5, Math.round(lo * 1e5) / 1e5] : null, p, u });
  }
  return out;
}

/** Adds one Melbourne day to our record: { since, days: { 'YYYY-MM-DD': { U91: [lowest, middle, stations] } } }. Later runs of the day replace it. */
export function record(hist, list, day, keep = 400) {
  const h = hist?.days ? hist : { since: day, days: {} }, row = {};
  for (const t of TYPES) { const v = list.map((s) => s.p[t]).filter((x) => x != null); if (v.length) row[t] = [Math.min(...v), median(v), v.length]; }
  const days = { ...h.days, [day]: row };
  return { since: h.since, days: Object.fromEntries(Object.keys(days).sort().slice(-keep).map((d) => [d, days[d]])) };
}
