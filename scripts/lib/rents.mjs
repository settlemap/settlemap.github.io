// Parsers for the state rent tables (rows from xlsx sheet_to_json with header: 1).
// Each returns { key: { all: [median, yearChangePct|null, bonds|null], f1: [median], f2: [median], h3: [median] } }
// where key is a postcode (NSW) or a lower-case suburb name (VIC, SA). Medians are weekly dollars.

const num = (v) => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[,$%]/g, '')); return Number.isFinite(n) ? n : null; };
const pct = (v) => { const n = num(v); return n == null ? null : Math.round(n * 10) / 10; };
const put = (out, k, field, val) => { if (val?.[0] == null) return; (out[k] ??= {})[field] = val; };

// NSW DCJ rent tables, sheet "Postcode": postcode, dwelling type, bedrooms, Q1, median, Q3, new bonds, held, q change, annual change.
export function nswRents(rows) {
  const out = {};
  const pick = { 'Total|Total': 'all', 'Flat/Unit|1 Bedroom': 'f1', 'Flat/Unit|2 Bedrooms': 'f2', 'House|3 Bedrooms': 'h3' };
  for (const r of rows) {
    const f = pick[`${r[1]}|${r[2]}`]; const pc = num(r[0]);
    if (!f || !pc) continue;
    put(out, String(pc), f, f === 'all' ? [num(r[4]), pct(r[9]), num(r[6])] : [num(r[4])]);
  }
  return out;
}

// VIC moving annual median rent by suburb and town: one sheet per dwelling type; columns are Count/Median pairs by quarter.
// A row can name several suburbs joined by "-" ("Albert Park-Middle Park-West St Kilda").
const MON = { Mar: 1, Jun: 2, Sep: 3, Dec: 4 };
/** 'Jun 2026' -> '2026-Q2'. */
export const quarterOf = (h) => { const m = String(h ?? '').match(/^(Mar|Jun|Sep|Dec)\s+(\d{4})$/); return m ? `${m[2]}-Q${MON[m[1]]}` : null; };

export function vicRents(sheets) {
  const out = {}; let period = null;
  const pick = { 'All properties': 'all', '1 bedroom flat': 'f1', '2 bedroom flat': 'f2', '3 bedroom house': 'h3' };
  for (const [name, rows] of Object.entries(sheets)) {
    const f = pick[name]; if (!f) continue;
    const head = rows[1] || [];
    const last = head.length - 1; // the last Median column
    period ??= head[last] || null;
    // Column A names the area (a council, or a region outside Melbourne) once, on the first row of its block.
    let area = null;
    for (const r of rows.slice(3)) {
      if (r?.[0]) area = String(r[0]).trim();
      if (!r?.[1]) continue;
      const m = num(r[last]), m0 = num(r[last - 8]), n = num(r[last - 1]);
      const ch = m != null && m0 ? Math.round((m / m0 - 1) * 1000) / 10 : null;
      // Every quarter's median, oldest first: [['2000-Q1', 250], ...]; gaps are left out.
      const hist = [];
      for (let i = 3; i <= last; i += 2) { const q = quarterOf(head[i]), v = num(r[i]); if (q && v != null) hist.push([q, v]); }
      for (const sub of String(r[1]).split('-').map((s) => s.trim().toLowerCase()).filter(Boolean)) {
        put(out, sub, f, f === 'all' ? [m, ch, n] : [m]);
        if (area && out[sub]) out[sub].area ??= area;
        if (out[sub]?.[f] && hist.length) (out[sub].hist ??= {})[f] = hist;
      }
    }
  }
  return { rents: out, period };
}

// SA private rent report, sheet "Suburb": flats 1/2/3/4+ bed pairs, flat totals, houses 1/2/3/4+ pairs, house totals, other, total.
export function saRents(rows, prevRows = []) {
  const read = (rs) => {
    const o = {};
    for (const r of rs) {
      if (!r?.[0] || typeof r[0] !== 'string' || r.length < 20) continue;
      o[r[0].trim().toLowerCase()] = { all: [num(r[26]), null, num(r[25])], f1: [num(r[2])], f2: [num(r[4])], h3: [num(r[16])] };
    }
    return o;
  };
  const now = read(rows), before = read(prevRows), out = {};
  for (const [k, v] of Object.entries(now)) {
    const m0 = before[k]?.all[0];
    if (v.all[0] != null && m0) v.all[1] = Math.round((v.all[0] / m0 - 1) * 1000) / 10;
    for (const f of ['all', 'f1', 'f2', 'h3']) put(out, k, f, v[f]);
  }
  return out;
}

// The quarter a report covers, from its title line ("Reporting period: April to June 2026", "April-June 2026").
export function periodOf(rows) {
  for (const r of rows.slice(0, 6)) { const m = String(r?.[0] ?? '').match(/([A-Z][a-z]+)\s*(?:to|-|–)\s*([A-Z][a-z]+ \d{4})/); if (m) return `${m[1]}–${m[2]}`; }
  return null;
}
