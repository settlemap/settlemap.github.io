// Suburb boundaries + 2021 Census population (ABS, CC BY 4.0), joined with
// data/stats.json. Adds a rate per 1,000 residents and a band (1-5) that ranks
// each suburb against the other suburbs in its own state, because each state's
// dataset counts different offences and cannot be compared across states.
// Writes data/areas.geojson and adds population/rate/band to data/stats.json.
import { readFile, writeFile } from 'node:fs/promises';

const Q = 'https://geo.abs.gov.au/arcgis/rest/services/Hosted/ABS_Socio_Economic_Indexes_for_Areas_SEIFA_by_2021_SAL/FeatureServer/0/query';
const CODE = { NSW: '1', VIC: '2', QLD: '3', SA: '4', WA: '5', TAS: '6', NT: '7', ACT: '8' };
const TYPE_BANDS = ['theft', 'breakin', 'assault', 'damage', 'robbery', 'fraud'];
const MIN_POP = 300; // below this a rate swings wildly (CBD fringes, industrial areas)
const UA = 'SafeMapAustralia/1.0 (+https://safemapaustralia.github.io; reads ABS open data)';
const statsUrl = new URL('../data/stats.json', import.meta.url);
const stats = JSON.parse(await readFile(statsUrl, 'utf8'));

// QLD publishes by council area, so it uses ABS council (LGA) boundaries + Census population.
const LGA_Q = 'https://geo.abs.gov.au/arcgis/rest/services/Hosted/ABS_2021_Census_G01_LGA/FeatureServer/0/query';
async function lgaFor(state) {
  const p = new URLSearchParams({ where: `lga_code_2021 LIKE '${CODE[state]}%'`, outFields: 'lga_name_2021,tot_p_p', outSR: '4326',
    geometryPrecision: '4', maxAllowableOffset: '0.003', resultRecordCount: '2000', f: 'geojson' });
  const j = await (await fetch(`${LGA_Q}?${p}`, { headers: { 'User-Agent': UA } })).json();
  // Present them like the suburb layer so the rest of the code is shared.
  return j.features.map((f) => ({ ...f, properties: { sal_name_2021: f.properties.lga_name_2021, urp: f.properties.tot_p_p } }));
}

async function salFor(state) {
  const out = [];
  for (let offset = 0; ; offset += 2000) {
    const p = new URLSearchParams({
      where: `sal_code_2021 LIKE '${CODE[state]}%'`, outFields: 'sal_code_2021,sal_name_2021,urp',
      outSR: '4326', geometryPrecision: '4', maxAllowableOffset: '0.0015',
      resultOffset: String(offset), resultRecordCount: '2000', orderByFields: 'sal_code_2021', f: 'geojson',
    });
    const res = await fetch(`${Q}?${p}`, { headers: { 'User-Agent': UA } });
    const j = await res.json();
    out.push(...j.features);
    if (j.features.length < 2000) break;
  }
  return out;
}

// Names: "Kingswood (Penrith - NSW)" in ABS, "Kingswood (Penrith)" in BOCSAR,
// "Richmond (Vic.)" in ABS. Split into a base name and a council qualifier.
const clean = (x) => x.toUpperCase().replace(/\bSAINT\b/g, 'ST').replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
const STATE_Q = /^(NSW|VIC|QLD|SA|WA|TAS|NT|ACT)$/;
function split(name) {
  const m = name.match(/^(.*?)\s*\((.*)\)\s*$/);
  const base = clean(m ? m[1] : name);
  let q = m ? clean(m[2].replace(/\s+-\s+\w+\.?$/, '')) : '';
  if (STATE_Q.test(q)) q = '';
  return { base, q };
}
// Match a stats suburb to exactly one ABS suburb, or to none if it is ambiguous.
function matcher(sal) {
  const byBase = new Map();
  for (const f of sal) {
    const k = split(f.properties.sal_name_2021);
    (byBase.get(k.base) || byBase.set(k.base, []).get(k.base)).push({ f, q: k.q });
  }
  return (name) => {
    const { base, q } = split(name);
    const c = byBase.get(base) || [];
    if (q) {
      const hit = c.filter((x) => x.q && (x.q.startsWith(q) || q.startsWith(x.q)));
      return hit.length === 1 ? hit[0].f : null;
    }
    if (c.length === 1) return c[0].f;
    const plain = c.filter((x) => !x.q);
    return plain.length === 1 ? plain[0].f : null; // several same-named places: don't guess
  };
}

// Quintile cut points of a sorted list; equal values always land in the same band
// (e.g. every suburb with zero robberies is band 1).
const quintiles = (sorted) => [1, 2, 3, 4].map((k) => sorted[Math.floor((k / 5) * sorted.length)] ?? 0);
const bandOf = (v, cuts) => 1 + cuts.filter((c) => v > c).length;

const features = [];
for (const state of Object.keys(stats.states).filter((st) => stats.states[st].level !== 'region')) {
  const sal = stats.states[state].level === 'lga' ? await lgaFor(state) : await salFor(state);
  const find = matcher(sal);
  const used = new Set();
  const subs = stats.suburbs.filter((s) => s.state === state);
  let matched = 0;
  for (const s of subs) {
    const f = find(s.name);
    if (!f || used.has(f)) continue; // one ABS suburb never feeds two stats rows
    used.add(f);
    matched++;
    s.pop = f.properties.urp;
    if (s.pop >= MIN_POP && !s.noIncidents) s.rate = Math.round((s.total / s.pop) * 10000) / 10; // per 1,000, one decimal
    f.properties._s = s;
  }
  // Bands: quintiles of the rate among this state's suburbs.
  const rated = subs.filter((s) => s.rate != null).sort((a, b) => a.rate - b.rate);
  const cut = quintiles(rated.map((x) => x.rate));
  rated.forEach((x) => { x.band = bandOf(x.rate, cut); });
  stats.states[state].bands = cut;
  // Per-type rates and bands, for "is this suburb bad for break-ins?".
  for (const g of TYPE_BANDS) {
    const r = subs.filter((x) => x.rate != null).map((x) => ({ x, v: ((x.groups[g] || 0) / x.pop) * 1000 })).sort((a, b) => a.v - b.v);
    const cuts = quintiles(r.map((e) => e.v));
    r.forEach(({ x, v }) => {
      (x.typeRate ??= {})[g] = Math.round(v * 10) / 10;
      (x.typeBand ??= {})[g] = bandOf(v, cuts);
    });
    (stats.states[state].typeMedian ??= {})[g] = Math.round((r[Math.floor(r.length / 2)]?.v || 0) * 10) / 10;
  }
  stats.states[state].median = rated[Math.floor(rated.length / 2)]?.rate;
  for (const f of sal) {
    const s = f.properties._s;
    if (!s || !f.geometry || !s.band) continue; // unrated areas are left uncoloured
    features.push({ type: 'Feature', geometry: f.geometry,
      properties: { n: s.name, st: state, b: s.band || 0, r: s.rate ?? null, t: s.total, ...(s.kind ? { k: s.kind } : {}) } });
  }
  console.log(`${state}: ${matched}/${subs.length} suburbs matched to ABS, ${rated.length} rated`);
}

await writeFile(new URL('../data/areas.geojson', import.meta.url), JSON.stringify({ type: 'FeatureCollection', features }));
await writeFile(statsUrl, JSON.stringify(stats));
