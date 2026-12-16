// Census 2016 community profile per suburb (ABS State Suburbs, SSC), from the GCP DataPack CSVs, for the
// "then and now" history on suburb pages. Same definitions as the 2021 profile in lib/census.mjs.
// A 2016 suburb only counts as the same place as its 2021 suburb when the name matches and the area is within
// AREA_TOL; anything else (split, merged, redrawn) gets no history rather than a misleading comparison.
import { salName } from './census.mjs';

export const AREA_TOL = 0.02;

/** CSV text (plain, no quoted commas) into rows of objects. */
export function csv(text) {
  const [head, ...lines] = text.trim().split(/\r?\n/);
  const cols = head.split(',');
  return lines.map((l) => { const v = l.split(','); return Object.fromEntries(cols.map((c, i) => [c, v[i]])); });
}

// "POL_CL_Cantones_Tot" -> "Cantonese". Totals, "other" groups and not-stated are dropped.
const FIX = { Cantones: 'Cantonese', Persian_ED: 'Persian', AIndLng: 'Australian Indigenous languages' };
export function langName(col) {
  const m = col.match(/^POL_(?:CL_|IAL_|SAL_)?(.+)_Tot$/);
  if (!m || /(^|_)(Tot|Oth|SOLSE|SEO|NS)$|^Tot_|_Tot_/.test(m[1])) return null;
  return FIX[m[1]] || m[1].replace(/_/g, ' ');
}

const n = (v) => { const x = Number(v); return Number.isFinite(x) ? x : null; };
const pct = (a, b) => (b > 0 && a != null ? Math.round((a / b) * 1000) / 10 : null);

/**
 * tables: { g02, g13 (G13A..D rows), g33 } keyed by SSC_CODE_2016; ssc: code -> { name, area };
 * sal: lower-case 2021 name -> area. Returns lower-case name -> profile, matched suburbs only.
 */
export function build2016({ g02, g13, g33 }, ssc, sal) {
  const by = new Map();
  const get = (c) => { if (!by.has(c)) by.set(c, {}); return by.get(c); };
  for (const r of g02) Object.assign(get(r.SSC_CODE_2016), { age: n(r.Median_age_persons), income: n(r.Median_tot_hhd_inc_weekly), rent: n(r.Median_rent_weekly), hh: n(r.Average_household_size) });
  for (const r of g13) {
    const p = get(r.SSC_CODE_2016); p.lang ??= {};
    for (const [k, v] of Object.entries(r)) {
      if (k === 'P_Tot_Tot') p.people = n(v);
      else if (k === 'PSEO_Tot') p.en = n(v);
      else { const name = langName(k); if (name && n(v) > 0) p.lang[name] = n(v); }
    }
  }
  for (const r of g33) Object.assign(get(r.SSC_CODE_2016), { homes: n(r.Total_Total), rented: n(r.R_Tot_Total), flats: n(r.Total_DS_Flat_apart) });
  const out = {};
  for (const [code, p] of by) {
    const s = ssc.get(String(code));
    if (!s || !(p.people > 0)) continue;
    // Same naming as the 2021 profiles: a bracket that only names the state goes, one naming the area stays.
    const key = salName(s.name).toLowerCase();
    const a21 = sal.get(key);
    if (!a21 || !s.area || Math.abs(s.area / a21 - 1) > AREA_TOL) continue;
    out[key] = {
      year: 2016, people: p.people, medianAge: p.age, hhSize: p.hh, weeklyIncome: p.income || null, medianRent: p.rent || null,
      englishOnly: pct(p.en, p.people), rentedShare: pct(p.rented, p.homes), apartments: pct(p.flats, p.homes),
      languages: Object.entries(p.lang || {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, v]) => ({ name, share: pct(v, p.people) })).filter((l) => l.share >= 1),
    };
  }
  return out;
}
