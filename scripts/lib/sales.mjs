// Median sale prices by suburb from the Valuer-General Victoria Property Sales Report time series (data.vic, CC BY 4.0).
// Sheet layout: Locality, then a (median, mark) pair per year, then a preliminary next-year pair. Some values carry a
// "^" mark that the files and the dataset page don't explain; we keep the value and pass the mark on unexplained.

const num = (v) => { const n = Number(String(v ?? '').replace(/[,$\s]/g, '')); return Number.isFinite(n) && n > 0 ? n : null; };

/** rows (sheet_to_json header:1) -> { 'preston': { history: [{year, median, marked?}], prelim: {year, median, marked?}|null } } */
export function parseSales(rows) {
  const head = rows.find((r) => r?.[0] === 'Locality');
  if (!head) throw new Error('no Locality header');
  const years = [];
  for (let i = 1; i < head.length; i += 2) if (/^\d{4}$/.test(String(head[i]))) years.push([i, +head[i]]);
  const iPre = head.indexOf('Prelim');
  const preYear = iPre > 0 ? +rows[rows.indexOf(head) + 1]?.[iPre] || null : null;
  const out = {};
  for (const r of rows.slice(rows.indexOf(head) + 1)) {
    const name = String(r?.[0] ?? '').trim();
    if (!name || !/[A-Z]/.test(name)) continue;
    const cell = (i, year) => { const m = num(r[i]); return m == null ? null : { year, median: m, ...(String(r[i + 1] ?? '').includes('^') ? { marked: true } : {}) }; };
    const history = years.map(([i, y]) => cell(i, y)).filter(Boolean);
    if (!history.length) continue;
    out[name.toLowerCase()] = { history, prelim: iPre > 0 && preYear ? cell(iPre, preYear) : null };
  }
  return out;
}

/** One record's answer from the house and unit tables. name: the suburb's own name ("Ascot (Greater Bendigo)"). */
export function salesAnswer(name, houses, units) {
  const k = name.toLowerCase();
  const pick = (t) => { const x = t?.[k]; if (!x) return null; const last = x.history.at(-1); return { median: last.median, year: last.year, history: x.history, prelim: x.prelim }; };
  const house = pick(houses), unit = pick(units);
  if (!house && !unit) return null;
  return { house, unit, asOf: Math.max(house?.year || 0, unit?.year || 0), source: 'vgv-property-sales' };
}
