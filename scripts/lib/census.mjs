// Census 2021 community profile per suburb (ABS Suburbs and Localities, SAL), from ABS Data API CSV rows.
// Pure helpers: scripts/census.mjs downloads, these shape the result (tests/census.test.mjs).

export const STATE_OF = { 1: 'NSW', 2: 'VIC', 3: 'QLD', 4: 'SA', 5: 'WA', 6: 'TAS', 7: 'NT', 8: 'ACT' };

// "Abbotsford (NSW)", "Kew (Vic.)" -> "Abbotsford", "Kew": a bracket naming only the state goes, the state is kept
// separately. "Ascot (Ballarat - Vic.)" -> "Ascot (Ballarat)": that bracket tells two Victorian Ascots apart, and
// is how the suburb pages name them, so it stays (dropping it put both Ascots under one key, one lost).
const ST = String.raw`(?:NSW|Vic\.?|Qld|SA|WA|Tas\.?|NT|ACT|OT)`;
export const salName = (s) => String(s).replace(new RegExp(String.raw`\s*\(${ST}\)\s*$`), '').replace(new RegExp(String.raw`\s+-\s+${ST}\)\s*$`), ')').trim();
export const keyOf = (name, state) => `${salName(name).toLowerCase()}|${state}`;

// SDMX-CSV text into rows of objects (no quoted commas in these files).
export function csvRows(text) {
  const [head, ...lines] = text.trim().split(/\r?\n/);
  const cols = head.split(',');
  return lines.map((l) => { const v = l.split(','); return Object.fromEntries(cols.map((c, i) => [c, v[i]])); });
}

// Languages shown by name; the totals and catch-all groups are left out.
const SKIP_LANG = new Set(['_T', '1', 'O_T', '71', '52', '65', '_N']);
const MED = { 1: 'age', 4: 'income', 6: 'rent', 8: 'hh' };

// rows: { g02, g13, tenure, dwell, seifa } arrays of CSV rows; names: SAL code -> name. Returns key -> profile.
export function buildProfiles({ g02, g13, tenure, dwell, seifa }, names) {
  const by = new Map();
  const get = (code) => {
    if (!by.has(code)) by.set(code, { lang: {} });
    return by.get(code);
  };
  for (const r of g02) if (MED[r.MEDAVG]) get(r.REGION)[MED[r.MEDAVG]] = +r.OBS_VALUE;
  for (const r of g13) {
    const p = get(r.REGION), v = +r.OBS_VALUE;
    if (r.LANP === '_T') p.people = v;
    else if (r.LANP === '1') p.en = v;
    else if (r.LANP === '7104') p.mandarin = v;
    else if (r.LANP === '7101') p.cantonese = v;
    else if (r.LANP === '71') p.chinese = v;
    if (!SKIP_LANG.has(r.LANP) && !r.LANP.endsWith('_O') && v > 0) p.lang[r.LANP] = v;
  }
  for (const r of tenure) { const p = get(r.REGION); if (r.TENLLD === '_T') p.homes = +r.OBS_VALUE; if (r.TENLLD === 'R_T') p.rented = +r.OBS_VALUE; }
  for (const r of dwell) if (r.STRD === '3') get(r.REGION).flats = +r.OBS_VALUE;
  for (const r of seifa) if (r.SEIFA_MEASURE === 'RWSD') get(r.SAL).seifa = +r.OBS_VALUE;
  const pct = (a, b) => (b > 0 && a != null ? Math.round((a / b) * 1000) / 10 : null);
  const out = {};
  for (const [code, p] of by) {
    const state = STATE_OF[String(code)[0]];
    const name = names.get(code);
    if (!state || !name || !(p.people > 0)) continue;
    const langs = Object.entries(p.lang).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => [k, pct(v, p.people)]).filter(([, v]) => v >= 1);
    out[keyOf(name, state)] = {
      people: p.people, age: p.age ?? null, income: p.income || null, rent: p.rent || null, hh: p.hh ?? null,
      enOnly: pct(p.en, p.people), chinese: pct(p.chinese, p.people), langs,
      rented: pct(p.rented, p.homes), flats: pct(p.flats, p.homes), seifa: p.seifa || null,
    };
  }
  return out;
}
