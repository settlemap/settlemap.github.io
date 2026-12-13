// EPA Victoria AirWatch: validated hourly readings by site (CC BY 4.0) -> a year of fine particles (PM2.5) per site.
import { km } from '../../public/lib/labels.js';

// National 24-hour PM2.5 standard (NEPM, Ambient Air Quality), µg/m³.
export const DAY_LIMIT = 25;

/** Metadata sheet rows -> [{id, name, at}] from its "location_id | location_name | latitude | longitude" table. */
export function parseSites(meta) {
  const i = meta.findIndex((r) => r[0] === 'location_id' && r[2] === 'latitude');
  if (i < 0) return [];
  const out = [];
  for (const r of meta.slice(i + 1)) {
    if (!Number.isFinite(+r[0]) || !Number.isFinite(+r[2]) || r[0] === '' || r[0] == null) break;
    out.push({ id: +r[0], name: String(r[1]).trim(), at: [+(+r[2]).toFixed(5), +(+r[3]).toFixed(5)] });
  }
  return out;
}

/** One site's sheet rows (header first) -> {mean, days, daysOver} for PM2.5, or null without it. Days need 18+ hours. */
export function pm25Year(rows) {
  const h = rows[0] || [], iV = h.indexOf('SBPM25'), iT = h.indexOf('datetime_AEST');
  if (iV < 0) return null;
  const day = new Map();
  for (const r of rows.slice(1)) {
    const v = r[iV];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const d = String(r[iT]).slice(0, 10), x = day.get(d) || [0, 0];
    day.set(d, [x[0] + v, x[1] + 1]);
  }
  const full = [...day.values()].filter(([, n]) => n >= 18).map(([s, n]) => s / n);
  if (full.length < 200) return null; // under ~55% of the year is not a year
  return { mean: +(full.reduce((a, b) => a + b, 0) / full.length).toFixed(1), days: full.length, daysOver: full.filter((v) => v > DAY_LIMIT).length };
}

/** Nearest site within 25 km, with its PM2.5 year when it measures it. */
export function airAnswer(at, air) {
  const x = (air?.sites || []).map((s) => ({ s, d: km(at, s.at) })).filter((x) => x.d <= 25).sort((a, b) => a.d - b.d)[0];
  if (!x) return null;
  return { name: x.s.name, km: Math.round(x.d * 10) / 10, at: x.s.at, url: 'https://www.epa.vic.gov.au/for-community/airwatch', year: air.year, pm25: x.s.pm25 || null, limit: DAY_LIMIT, source: 'epa-airwatch' };
}
