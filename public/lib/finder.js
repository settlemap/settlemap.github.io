// Suburb finder: pure filtering over the rows of suburbs/vic/_finder.json, so it can be tested
// without the page. A row: { id, crimePct, rent: { '1br', '2br', '3h' }, bpa, flood, schoolKm, edKm, hub }.
// crimePct = the suburb page's percentile: share of other rated VIC suburbs with a LOWER rate
// (higher = more crime; null when unrated). "Safer than half" is crimePct < 50, "than 3 in 4" < 25.

export const FINDER_DEFAULT = { safer: 0, bed: '2br', rent: 0, noFire: false, noFlood: false, school: 0, ed: 0 };
export const BEDS = ['1br', '2br', '3h'];
export const STEPS = { safer: [50, 75], rent: [400, 500, 600, 700], school: [2, 5, 10], ed: [5, 10, 20] };

// Each active filter as [key, test]; a test returns true (passes), false (fails) or null (no data).
function tests(q) {
  const out = [];
  if (q.safer) out.push(['safer', (r) => (r.crimePct == null ? null : r.crimePct < 100 - q.safer)]);
  if (q.rent) out.push(['rent', (r) => { const v = r.rent?.[q.bed]; return v == null ? null : v <= q.rent; }]);
  if (q.noFire) out.push(['noFire', (r) => (r.bpa == null ? null : !r.bpa)]);
  if (q.noFlood) out.push(['noFlood', (r) => (r.flood == null ? null : !r.flood)]);
  if (q.school) out.push(['school', (r) => (r.schoolKm == null ? null : r.schoolKm <= q.school)]);
  if (q.ed) out.push(['ed', (r) => (r.edKm == null ? null : r.edKm <= q.ed)]);
  return out;
}
export const activeKeys = (q) => tests(q).map(([k]) => k);

// rows: candidate rows (already limited to the place or map view). Returns the matches, safest first,
// how many were left out only for missing data, and which single filter, if dropped, would let in the most.
export function runFinder(rows, q) {
  const ts = tests(q);
  const found = [], gain = Object.fromEntries(ts.map(([k]) => [k, 0]));
  let missing = 0;
  for (const r of rows) {
    const res = ts.map(([k, f]) => [k, f(r)]);
    const fails = res.filter(([, v]) => v !== true);
    if (!fails.length) { found.push(r); continue; }
    if (fails.every(([, v]) => v === null)) missing++;
    if (fails.length === 1 && fails[0][1] === false) gain[fails[0][0]]++;
  }
  found.sort((a, b) => (a.crimePct ?? 101) - (b.crimePct ?? 101));
  const loosen = Object.entries(gain).sort((a, b) => b[1] - a[1]).find(([, n]) => n > 0) || null;
  return { found, missing, loosen: loosen && { key: loosen[0], n: loosen[1] } };
}

// _finder.json → rows. It is an array of [id, crimePct, rent, bpa, flood, govSchoolKm, edKm, hub];
// { fields, rows } and plain objects are accepted too.
export const FINDER_FIELDS = ['id', 'crimePct', 'rent', 'bpa', 'flood', 'schoolKm', 'edKm', 'hub'];
export function finderRows(d) {
  if (!d) return [];
  if (Array.isArray(d)) return d.map((a) => (Array.isArray(a) ? Object.fromEntries(FINDER_FIELDS.map((k, i) => [k, a[i]])) : a));
  const f = d.fields || [];
  return (d.rows || []).map((a) => Object.fromEntries(f.map((k, i) => [k, a[i]])));
}

// The finder in the address (?fq=safer75,2br500,fire,flood,school2,ed10), so a search can be shared.
// Only listed steps are read back; anything else is ignored.
export function finderToParam(q) {
  const t = [];
  if (q.safer) t.push(`safer${q.safer}`);
  if (q.rent) t.push(`${q.bed}${q.rent}`);
  if (q.noFire) t.push('fire');
  if (q.noFlood) t.push('flood');
  if (q.school) t.push(`school${q.school}`);
  if (q.ed) t.push(`ed${q.ed}`);
  return t.join(',');
}
export function finderFromParam(s) {
  const q = { ...FINDER_DEFAULT };
  for (const tok of String(s || '').split(',').slice(0, 8)) {
    let m;
    if ((m = tok.match(/^safer(\d+)$/)) && STEPS.safer.includes(+m[1])) q.safer = +m[1];
    else if ((m = tok.match(/^(1br|2br|3h)(\d+)$/)) && STEPS.rent.includes(+m[2])) { q.bed = m[1]; q.rent = +m[2]; }
    else if (tok === 'fire') q.noFire = true;
    else if (tok === 'flood') q.noFlood = true;
    else if ((m = tok.match(/^school(\d+)$/)) && STEPS.school.includes(+m[1])) q.school = +m[1];
    else if ((m = tok.match(/^ed(\d+)$/)) && STEPS.ed.includes(+m[1])) q.ed = +m[1];
  }
  return q;
}
