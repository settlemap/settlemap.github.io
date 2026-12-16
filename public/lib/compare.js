// Compare page (/compare/): which figures to line up for up to five suburbs, how to read each from a suburb
// record (/suburbs/vic/<id>.json), and which value is best. Pure; public/compare.js draws the table.

import { councilKey } from './council-key.js';

export const MAX = 5;
/** Above this many km², figures measured from the suburb's centre say little about a given street. */
export const BIG_KM2 = 10;

/** Area of a GeoJSON Polygon or MultiPolygon outline in km² (outer rings, local flat projection). */
export function areaKm2(outline) {
  if (!outline?.coordinates) return null;
  const rings = outline.type === 'Polygon' ? [outline.coordinates[0]] : outline.type === 'MultiPolygon' ? outline.coordinates.map((p) => p[0]) : [];
  let t = 0;
  for (const ring of rings) {
    const k = Math.cos((ring.reduce((a, p) => a + p[1], 0) / ring.length) * Math.PI / 180) * 111.32 ** 2;
    let a = 0;
    ring.forEach(([x1, y1], i) => { const [x2, y2] = ring[(i + 1) % ring.length]; a += x1 * y2 - x2 * y1; });
    t += Math.abs(a) / 2 * k;
  }
  return rings.length ? Math.round(t * 10) / 10 : null;
}

const pct = (x) => (x == null ? null : Math.round(x * 1000) / 10);
const typeRate = (r, k) => r.answers?.crime?.byType?.find((x) => x.key === k)?.rate ?? null;
// Council-wide figures, from the council files passed in o.cx ({ rents, waste, pokies }); the same for every suburb of a council.
const cx = (r, o, f) => { const k = councilKey(r.civic?.council); return k && o?.cx ? f(o.cx, k) ?? null : null; };
// Not for places too small to rank: 5 offences to 6 is not a 20% rise worth flagging.
const change = (c) => (c?.total != null && c?.prev && !c.small ? Math.round((c.total / c.prev - 1) * 1000) / 10 : null);

/** Rows by group. get: record -> number or null (or a string for yes/no facts); better: 'low' | 'high' | null
 *  (null: shown, never marked, where neither direction is better for everyone, such as age or price). */
export const GROUPS = [
  ['safety', [
    { k: 'crimeRate', get: (r) => r.answers?.crime?.rate ?? null, better: 'low', unit: 'per1000' },
    { k: 'crimePct', get: (r) => r.answers?.crime?.percentile ?? null, better: 'low', unit: 'pctOf', hl: false },
    { k: 'crimeChange', get: (r) => change(r.answers?.crime), better: 'low', unit: 'change' },
    { k: 'breakin', get: (r) => typeRate(r, 'breakin'), better: 'low', unit: 'per1000' },
    { k: 'assault', get: (r) => typeRate(r, 'assault'), better: 'low', unit: 'per1000' },
    { k: 'theft', get: (r) => typeRate(r, 'theft'), better: 'low', unit: 'per1000' },
    { k: 'crashes', get: (r) => (r.answers?.crashes ? (r.answers.crashes.fatal || 0) + (r.answers.crashes.serious || 0) : null), better: 'low', centre: true },
    { k: 'bushfire', get: (r) => r.answers?.bushfire?.status ?? null, better: 'out', unit: 'inout', centre: true },
    { k: 'flood', get: (r) => r.answers?.flood?.status ?? null, better: 'out', unit: 'inout', centre: true },
    { k: 'fires', get: (r) => r.fires?.count ?? null, better: 'low', centre: true },
  ]],
  ['housing', [
    { k: 'rent', get: (r) => r.renting?.median ?? null, better: 'low', unit: 'weekly' },
    { k: 'rent1', get: (r) => r.renting?.byType?.['1br'] ?? null, better: 'low', unit: 'weekly', hl: false },
    { k: 'rent2', get: (r) => r.renting?.byType?.['2br'] ?? null, better: 'low', unit: 'weekly', hl: false },
    { k: 'rent3', get: (r) => r.renting?.byType?.['3house'] ?? null, better: 'low', unit: 'weekly', hl: false },
    { k: 'rentChange', get: (r) => pct(r.renting?.change), better: 'low', unit: 'change' },
    { k: 'house', get: (r) => r.sales?.house?.median ?? null, better: null, unit: 'money' },
    { k: 'unit', get: (r) => r.sales?.unit?.median ?? null, better: null, unit: 'money' },
  ]],
  ['people', [
    { k: 'area', get: (r) => areaKm2(r.outline), better: null, unit: 'km2' },
    { k: 'people', get: (r) => r.people?.people ?? r.pop?.value ?? null, better: null },
    { k: 'age', get: (r) => r.people?.medianAge ?? null, better: null },
    { k: 'income', get: (r) => r.people?.weeklyIncome ?? null, better: null, unit: 'weekly' },
    { k: 'renters', get: (r) => pct(r.people?.rentedShare), better: null, unit: 'pct' },
    { k: 'apartments', get: (r) => pct(r.people?.apartments), better: null, unit: 'pct' },
    { k: 'seifa', get: (r) => r.people?.seifa ?? null, better: 'high', unit: 'decile' },
  ]],
  ['around', [
    { k: 'toDest', get: (r, o) => (o?.custom ? o.custom.get(r.id?.split('/')[1])?.min ?? null : r.commute?.to?.find((x) => x.id === (o?.dest || 'cbd'))?.min ?? null), better: 'low', unit: 'min', centre: true },
    { k: 'commute', get: (r) => r.transport?.commute?.minutes ?? null, better: 'low', unit: 'min', centre: true },
    { k: 'train', get: (r) => r.transport?.train?.[0]?.km ?? null, better: 'low', unit: 'km', centre: true },
    { k: 'tram', get: (r) => r.transport?.tram?.stops ?? null, better: 'high', centre: true },
    { k: 'bus', get: (r) => r.transport?.bus?.stops ?? null, better: 'high', centre: true },
  ]],
  ['services', [
    { k: 'schools', get: (r) => r.schools?.near?.length ?? null, better: 'high', centre: true },
    { k: 'edKm', get: (r) => r.health?.nearestEd?.km ?? null, better: 'low', unit: 'km', centre: true },
    { k: 'edWait', get: (r) => r.health?.nearestEd?.medianStayMin ?? null, better: 'low', unit: 'hm', centre: true },
    { k: 'ed4h', get: (r) => pct(r.health?.nearestEd?.within4h), better: 'high', unit: 'pct', centre: true },
    { k: 'kidsEd', get: (r) => r.health?.childrensEd?.km ?? null, better: 'low', unit: 'km', centre: true },
    { k: 'primary', get: (r) => r.schools?.primary?.name ?? null, better: null, unit: 'text' },
    { k: 'secondary', get: (r) => r.schools?.secondary?.name ?? null, better: null, unit: 'text' },
  ]],
  ['living', [
    { k: 'mainRoad', get: (r) => pct(r.noise?.mainRoadShare), better: 'low', unit: 'pct' },
    { k: 'rail', get: (r) => pct(r.noise?.railShare), better: 'low', unit: 'pct' },
    { k: 'open', get: (r) => pct(r.green?.openSpaceShare), better: 'high', unit: 'pct' },
    { k: 'pm25', get: (r) => r.air?.pm25?.mean ?? null, better: 'low', unit: 'pm', centre: true },
    { k: 'council', get: (r) => r.civic?.council ?? null, better: null, unit: 'text' },
  ]],
  ['council', [
    { k: 'coRent', get: (r, o) => cx(r, o, (d, k) => d.rents?.councils?.[k]?.all?.now), better: 'low', unit: 'weekly', hl: false },
    { k: 'coAff', get: (r, o) => cx(r, o, (d, k) => d.rents?.affordable?.councils?.[k]?.pct), better: 'high', unit: 'pct', hl: false },
    { k: 'coPokies', get: (r, o) => cx(r, o, (d, k) => { const c = d.pokies?.councils?.[k]; return c ? (c.exp ? c.perAdult : 0) : null; }), better: 'low', unit: 'dollars', hl: false },
    { k: 'coKg', get: (r, o) => cx(r, o, (d, k) => d.waste?.councils?.[k]?.kg), better: 'low', unit: 'kg', hl: false },
    { k: 'coDiv', get: (r, o) => cx(r, o, (d, k) => d.waste?.councils?.[k]?.diverted), better: 'high', unit: 'pct', hl: false },
  ]],
];

/** Which columns hold the best value: none when fewer than two suburbs have one, or when they all tie. */
export function best(values, better) {
  if (!better) return [];
  const have = values.map((v, i) => [v, i]).filter(([v]) => v != null);
  if (have.length < 2) return [];
  if (better === 'out') { const outs = have.filter(([v]) => v === 'out'); return outs.length && outs.length < have.length ? outs.map(([, i]) => i) : []; }
  const nums = have.map(([v]) => +v), top = better === 'low' ? Math.min(...nums) : Math.max(...nums);
  if (nums.every((v) => v === top)) return [];
  return have.filter(([v]) => +v === top).map(([, i]) => i);
}

/** Suburb ids from the address (?s=brunswick,coburg), cleaned, de-duplicated, at most MAX. */
export function idsFromQuery(search) {
  const raw = new URLSearchParams(search).get('s') || '';
  return [...new Set(raw.split(',').map((s) => s.trim().toLowerCase()).filter((s) => /^[a-z0-9-]+$/.test(s)))].slice(0, MAX);
}

/** Which columns hold the worst value: only with three or more suburbs (with two, best already says it all). */
export function worst(values, better) {
  if (!better || values.filter((v) => v != null).length < 3) return [];
  if (better === 'out') { const have = values.filter((v) => v != null), ins = have.filter((v) => v === 'in'); return ins.length && ins.length < have.length ? values.map((v, i) => (v === 'in' ? i : -1)).filter((i) => i >= 0) : []; }
  return best(values, better === 'low' ? 'high' : 'low');
}

/** Whether a row tells the suburbs apart (for "only show differences"). */
export function differs(values) {
  const have = values.filter((v) => v != null);
  return have.length > 0 && (new Set(have.map(String)).size > 1 || have.length < values.length);
}

// How far the leader is ahead of the next suburb, relative to the next one's value: ranks what stands out most.
function gap(values, i, better) {
  if (better === 'out') return 1;
  const v = +values[i], rest = values.filter((x, j) => j !== i && x != null).map(Number);
  const next = better === 'low' ? Math.min(...rest) : Math.max(...rest);
  return Math.abs(v - next) / Math.max(Math.abs(next), 1);
}

/** Values to rank on: centre-based figures of big suburbs are left out (shown, never marked). */
export function markable(records, row, o) {
  return records.map((r) => (row.centre && areaKm2(r.outline) > BIG_KM2 ? null : row.get(r, o)));
}

/** Per suburb: what it is best at (wins) and what to watch (flags), largest margins first, records: suburb records in column order. Rows with hl: false are left out. */
export function standouts(records, n = 3, o) {
  const out = records.map(() => ({ wins: [], flags: [] }));
  for (const [, rows] of GROUPS) for (const row of rows) {
    if (!row.better || row.hl === false) continue;
    const vals = markable(records, row, o);
    for (const i of best(vals, row.better)) out[i].wins.push({ k: row.k, gap: gap(vals, i, row.better) });
    for (const i of worst(vals, row.better)) out[i].flags.push({ k: row.k, gap: gap(vals, i, row.better === 'low' ? 'high' : row.better === 'high' ? 'low' : 'out') });
  }
  const top = (a) => a.sort((x, y) => y.gap - x.gap).slice(0, n);
  return out.map((o) => ({ wins: top(o.wins), flags: top(o.flags).slice(0, 2) }));
}

/** The handful of rows for the share image: the ones people ask about first, with the best column marked. */
export const SHARE_KEYS = ['crimeRate', 'rent', 'house', 'toDest', 'commute', 'schools', 'edKm'];
export function shareRows(records, o) {
  const all = GROUPS.flatMap(([, rows]) => rows);
  return SHARE_KEYS.map((k) => all.find((r) => r.k === k)).filter(Boolean).map((row) => {
    const vals = records.map((r) => row.get(r, o));
    return { k: row.k, unit: row.unit, vals, best: best(markable(records, row, o), row.better) };
  }).filter((x) => x.vals.some((v) => v != null));
}
