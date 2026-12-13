// Suburb search for the map's search box: names, postcodes and small typos ("Glen Waverly", "boxhill").
// Pure functions over /suburbs/vic/index.json rows [id, name, postcode, band]; the UI renders what this returns.

const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const squash = (s) => norm(s).replace(/[^a-z0-9]/g, '');

/** Edit distance with transpositions, stopping early once it passes max. */
export function editDistance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v); best = Math.min(best, v);
    }
    if (best > max) return max + 1;
    prev2 = prev; prev = cur;
  }
  return prev[b.length];
}

/**
 * rows: [[id, name, postcode, band], ...]. Returns up to `limit` hits, best first:
 * { id, name, postcode, band, kind: 'name'|'postcode'|'typo', count? } where a postcode hit lists every suburb sharing it.
 */
export function searchSuburbs(rows, query, limit = 8) {
  const q = norm(query), qs = squash(query);
  if (!qs) return [];
  const out = [], seen = new Set();
  const add = (r, kind, score) => { if (seen.has(r[0])) return; seen.add(r[0]); out.push({ id: r[0], name: r[1], postcode: r[2], band: r[3], kind, score }); };
  // A postcode (3 or 4 digits typed): every suburb with that postcode, or starting with it.
  if (/^\d{3,4}$/.test(qs)) {
    for (const r of rows) if (r[2] && r[2].startsWith(qs)) add(r, 'postcode', r[2] === qs ? 0 : 1);
    return out.sort((a, b) => a.score - b.score || a.name.localeCompare(b.name)).slice(0, limit).map(({ score, ...x }) => x);
  }
  for (const r of rows) {
    const n = norm(r[1]), ns = squash(r[1]);
    // Whole words first ("box" → Box Hill before Boxwood), then shorter names.
    if (n.startsWith(q) || ns.startsWith(qs)) add(r, 'name', (n === q || n.startsWith(`${q} `) ? 0 : 0.5) + n.length / 1000);
    else if (n.split(' ').some((w) => w.startsWith(q))) add(r, 'name', 1 + n.length / 1000);
    else if (qs.length >= 3 && ns.includes(qs)) add(r, 'name', 2 + n.length / 1000);
  }
  // Typos only when the exact passes found little, and only for queries long enough to mean something.
  if (out.length < limit && qs.length >= 4) {
    const max = qs.length >= 8 ? 2 : 1;
    for (const r of rows) {
      if (seen.has(r[0])) continue;
      const ns = squash(r[1]);
      const d = Math.min(editDistance(qs, ns, max), editDistance(qs, ns.slice(0, qs.length), max));
      if (d <= max) add(r, 'typo', 3 + d + ns.length / 1000);
    }
  }
  return out.sort((a, b) => a.score - b.score).slice(0, limit).map(({ score, ...x }) => x);
}

/** The part of a name after what was typed, for bolding the prediction ("Box" → ["Box", " Hill"]). */
export function splitPrediction(name, query) {
  const q = String(query || '').trim();
  return q && name.toLowerCase().startsWith(q.toLowerCase()) ? [name.slice(0, q.length), name.slice(q.length)] : ['', name];
}
