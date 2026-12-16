// Builds one language-neutral record per suburb for the suburb pages (/vic/<slug>/), from data the other scripts
// already wrote. Pure functions only; scripts/suburbs.mjs does the reading, the planning lookups and the writing.
import { km } from '../../public/lib/labels.js';

export const CRASH_RADIUS_M = 500;
const MAX_POINTS = 200;

/** "Box Hill North" -> "box-hill-north"; names used twice in the state get "-<postcode>". */
export function slugs(list) {
  const base = (n) => n.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const seen = new Map();
  for (const s of list) seen.set(base(s.name), (seen.get(base(s.name)) || 0) + 1);
  return list.map((s) => (seen.get(base(s.name)) > 1 && s.postcode ? `${base(s.name)}-${s.postcode}` : base(s.name)));
}

/** Share (0-100) of the other rated suburbs whose rate is lower than this one. */
export function percentile(rate, rates) {
  const others = rates.filter((r) => r != null);
  if (rate == null || others.length < 2) return null;
  return Math.round((100 * others.filter((r) => r < rate).length) / others.length);
}

export function crimeAnswer(s, rates, meta) {
  // No recorded incidents in the last two years: unranked (a 0 rate would read as the safest suburb), with the
  // last year CSA had any and the yearly history, so the page can say so plainly.
  if (s.noIncidents) return { status: 'nodata', noIncidents: true, lastSeen: s.lastSeen ?? null, periodEnd: meta.periodEnd, trend: s.trend || [], trendYears: meta.labels || [], source: 'csa-vic' };
  // Too few residents for a fair rate (under 300, see areas.mjs): unranked, but CSA's counts are real and shown.
  if (s.rate == null && s.total != null) return { status: 'nodata', small: true, total: s.total, prev: s.prev ?? null, periodEnd: meta.periodEnd, trend: s.trend || [], trendYears: meta.labels || [], source: 'csa-vic' };
  if (s.rate == null) return { status: 'nodata', source: 'csa-vic' };
  const band = s.band;
  const types = ['theft', 'breakin', 'assault', 'damage', 'robbery', 'fraud'];
  return {
    status: band >= 4 ? 'higher' : band <= 2 ? 'lower' : 'typical',
    band, percentile: percentile(s.rate, rates), rate: s.rate, stateMedian: meta.median ?? null,
    total: s.total, prev: s.prev,
    // Yearly recorded offences. Past rates are left null: there is no yearly suburb population to divide by.
    history: (meta.labels || []).map((y, i) => ({ year: y, total: s.trend?.[i] ?? null, rate: i === (meta.labels.length - 1) ? s.rate : null })), periodEnd: meta.periodEnd, trend: s.trend || [], trendYears: meta.labels || [],
    byType: types.filter((k) => s.typeRate?.[k] != null).map((k) => ({ key: k, rate: s.typeRate[k], band: s.typeBand?.[k] ?? null, count: s.groups?.[k] ?? 0,
      history: s.groupTrend ? (meta.labels || []).map((y, i) => ({ year: y, count: s.groupTrend[k]?.[i] ?? 0 })) : null })),
    counts: s.groups || {}, source: 'csa-vic',
  };
}

const yearCache = new WeakMap();
const yearsOf = (pts) => { if (!yearCache.has(pts)) yearCache.set(pts, [...new Set(pts.map((p) => p[3]))].sort()); return yearCache.get(pts); };
/** Fatal and serious crashes within the radius of a point. points: [lat, lon, sev, year, state], sev 1 fatal, 2 serious. */
export function crashAnswer(at, points, years) {
  const r = CRASH_RADIUS_M / 1000;
  const near = points.filter((p) => Math.abs(p[0] - at[0]) < 0.01 && Math.abs(p[1] - at[1]) < 0.013 && km(at, p) <= r);
  return {
    status: near.length ? 'some' : 'none', radiusM: CRASH_RADIUS_M, years, checkedAt: 'centre',
    fatal: near.filter((p) => p[2] === 1).length, serious: near.filter((p) => p[2] === 2).length,
    // Every year of the dataset, zeros included, so the bars line up across suburbs.
    byYear: yearsOf(points).map((y) => ({ year: y, fatal: near.filter((p) => p[3] === y && p[2] === 1).length, serious: near.filter((p) => p[3] === y && p[2] === 2).length })),
    points: near.sort((a, b) => a[2] - b[2]).slice(0, MAX_POINTS).map((p) => [p[0], p[1], p[2] === 1 ? 'fatal' : 'serious', p[3]]),
    source: 'vic-crash',
  };
}

const FLOOD = ['LSIO', 'FO', 'SBO'];
const PLAN = ['MAEO', 'AEO', 'EMO', 'HO', 'BMO'];
/** Planning lookups at the centre: overlays [{scheme, code}], zones [code], bushfire prone true/false/null. */
export function planningAnswers(p) {
  if (!p) return { bushfire: { status: 'nodata', checkedAt: 'centre', source: 'vic-bpa' }, flood: { status: 'nodata', checkedAt: 'centre', source: 'vicmap-planning' }, planning: { items: [], checkedAt: 'centre', source: 'vicmap-planning' } };
  const ov = p.overlays || [];
  const flood = ov.filter((o) => FLOOD.includes(o.scheme)).map((o) => o.code);
  if ((p.zones || []).some((z) => /^UFZ/.test(z))) flood.push('UFZ');
  return {
    bushfire: { status: p.bpa == null ? 'nodata' : p.bpa ? 'in' : 'out', checkedAt: 'centre', source: 'vic-bpa' },
    flood: { status: flood.length ? 'in' : 'out', overlays: [...new Set(flood)], checkedAt: 'centre', source: 'vicmap-planning' },
    planning: { items: PLAN.map((k) => { const hit = ov.find((o) => o.scheme === k); return { key: k, status: hit ? 'in' : 'out', ...(hit ? { code: hit.code } : {}) }; }), checkedAt: 'centre', source: 'vicmap-planning' },
  };
}

/**
 * The rental report's row for a suburb key. Same-named places carry their council in brackets ("newtown (greater
 * geelong)") while the report has the plain name and its area ("newtown", Geelong): use it only when the area is
 * named in the bracket, so Newtown near Geelong gets Geelong's figures and Newtown in Golden Plains gets none.
 */
export function rentRow(rows, key) {
  if (!rows) return null;
  if (rows[key]) return rows[key];
  const m = /^(.+?) \((.+)\)$/.exec(key);
  const r = m && rows[m[1]];
  return r?.area && m[2].includes(r.area.toLowerCase()) ? r : null;
}

export function rentAnswer(r, period) {
  if (!r?.all?.[0]) return null;
  const v = (x) => x?.[0] ?? null;
  const h = (k) => (r.hist?.[k] || []).map(([p, m]) => ({ period: p, median: m }));
  return { median: r.all[0], history: h('all'), historyByType: { '1br': h('f1'), '2br': h('f2'), '3house': h('h3') }, change: r.all[1] != null ? Math.round(r.all[1] * 10) / 1000 : null, n: r.all[2] ?? null,
    byType: { '1br': v(r.f1), '2br': v(r.f2), '3house': v(r.h3) }, period, scope: 'new-lettings-moving-annual', source: 'dffh-rental-report' };
}

export function peopleAnswer(c, names) {
  if (!c) return null;
  const f = (x) => (x == null ? null : Math.round(x * 10) / 1000);
  return { people: c.people, medianAge: c.age, weeklyIncome: c.income, medianRent2021: c.rent, hhSize: c.hh,
    englishOnly: f(c.enOnly), rentedShare: f(c.rented), apartments: f(c.flats), seifa: c.seifa ?? null,
    languages: (c.langs || []).map(([k, v]) => ({ code: k, name: names[k]?.[0] || k, share: f(v) })), source: 'abs-census-2021' };
}

// Women's and eye-and-ear hospitals run specialist EDs (pregnancy, eyes), not general ones; children's hospitals get their own line.
const SPECIALIST = /women|eye and ear|eye & ear|dental/i, CHILD = /child/i;
const edsNear = (at, hospitals, kids = false) => hospitals.filter((x) => x.st === 'VIC' && x.at && !SPECIALIST.test(x.n) && CHILD.test(x.n) === kids).map((x) => ({ x, d: km(at, x.at) })).sort((a, b) => a.d - b.d);
// Page address of an emergency department: /hospital/<name without the [campus] part>/.
export const hospitalSlug = (n) => String(n || '').replace(/\s*\[.*\]$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const edOf = ({ x, d }) => ({ name: x.n, km: Math.round(d * 10) / 10, at: x.at, medianStayMin: x.med ?? null, within4h: x.in4 != null ? x.in4 / 100 : null, source: 'aihw-myhospitals', path: `/hospital/${hospitalSlug(x.n)}/` });
export function nearestEd(at, hospitals) {
  const h = edsNear(at, hospitals)[0];
  return h ? edOf(h) : null;
}
/** The next public emergency departments after the nearest one (straight-line distance). */
export function otherEds(at, hospitals, n = 2) {
  return edsNear(at, hospitals).slice(1, 1 + n).map(edOf);
}
/** The nearest children's hospital emergency department. */
export function childrensEd(at, hospitals) {
  const h = edsNear(at, hospitals, true)[0];
  return h ? edOf(h) : null;
}

export function neighbours(s, all, ids, n = 6) {
  return all.filter((o) => o !== s && o.rate != null && o.c).map((o) => ({ o, d: km(s.c, o.c) })).sort((a, b) => a.d - b.d).slice(0, n)
    .map(({ o, d }) => ({ id: ids.get(o), name: o.name, crimeBand: o.band, rate: o.rate, centre: o.c, km: Math.round(d * 10) / 10 }));
}

/**
 * Victoria-wide reference values for the "who lives here" tags, from the suburbs' own 2021 profiles
 * (ABS publishes no state total in the same tables). Each value is the population-weighted median across
 * suburbs: half of Victorians live in a suburb at or below it. Languages: share of all people counted.
 */
export function peopleBaseline(profiles) {
  const ps = profiles.filter((p) => p?.people > 0);
  const wmed = (k) => {
    const xs = ps.filter((p) => p[k] != null).map((p) => [p[k], p.people]).sort((a, b) => a[0] - b[0]);
    const half = xs.reduce((s, x) => s + x[1], 0) / 2;
    let run = 0;
    for (const [v, w] of xs) { run += w; if (run >= half) return v; }
    return null;
  };
  const total = ps.reduce((s, p) => s + p.people, 0), lang = {};
  for (const p of ps) for (const l of p.languages || []) lang[l.code] = (lang[l.code] || 0) + l.share * p.people;
  const keys = ['medianAge', 'hhSize', 'weeklyIncome', 'rentedShare', 'apartments', 'englishOnly'];
  return { method: 'population-weighted median of VIC suburbs, Census 2021', people: total, ...Object.fromEntries(keys.map((k) => [k, wmed(k)])),
    // Only a suburb's top three languages are kept, so small languages are undercounted state-wide: a floor, not a total.
    langShareFloor: Object.fromEntries(Object.entries(lang).map(([k, v]) => [k, Math.round((v / total) * 1000) / 1000]).filter(([, v]) => v >= 0.005).sort((a, b) => b[1] - a[1])),
    source: 'abs-census-2021' };
}
