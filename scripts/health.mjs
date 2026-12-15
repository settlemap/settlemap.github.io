// Source health across runs. Each feed script records only how its own last run went; this keeps the
// history: when each source last worked, and since when it has been failing. A source failing for more
// than two weeks is listed as stalled, so a dead feed gets noticed and fixed or retired, instead of
// sitting on the Sources page as "not reachable" for months.
// Reads the status lists in news.json, media.json, roads.json and air.json; writes data/health.json:
//   { updated, files: { news: <its updated> }, sources: { "<file>:<name>": { ok, lastOk, since, fails } } }
// A file whose `updated` has not changed since the last count was not rebuilt (its job was not due) and is skipped.
// `since` is the first failed run of the current failing streak, `fails` how many runs in a row failed.
import { readFile, writeFile } from 'node:fs/promises';

export const STALLED_DAYS = 14;
const FORGET_DAYS = 30; // a source we have not seen for this long was removed from the site

const data = (f) => new URL(`../data/${f}`, import.meta.url);
const load = (f) => readFile(data(f), 'utf8').then(JSON.parse, () => null);

// One status row → [key, ok, when the file was built]. Rows a feed skipped (read less often than every run) say nothing new.
export function rows(files, counted = {}) {
  const out = [];
  for (const [file, d] of Object.entries(files)) {
    if (!d || (d.updated && counted[file] === d.updated)) continue;
    for (const s of d?.status || []) {
      if (s.skipped) continue;
      const name = s.name || s.outlet || (s.state && `${s.state}${s.live ? ' live' : ''}`);
      if (name) out.push([`${file}:${name}`, !!s.ok, d.updated]);
    }
  }
  return out;
}

export function track(prev, seen, now = new Date(), files = {}) {
  const at = now.toISOString(), old = prev?.sources || {}, out = {};
  for (const [k, ok, when = at] of seen) {
    const p = old[k] || {};
    out[k] = ok ? { ok, lastOk: when, seen: when } : { ok, lastOk: p.lastOk || null, since: (!p.ok && p.since) || when, fails: (p.ok === false ? p.fails || 1 : 0) + 1, seen: when };
  }
  // Keep sources this run did not report (their script was not due) until they are long gone.
  for (const [k, v] of Object.entries(old)) if (!(k in out) && now - Date.parse(v.seen || v.lastOk || 0) < FORGET_DAYS * 864e5) out[k] = v;
  const counted = { ...prev?.files };
  for (const [f, d] of Object.entries(files)) if (d?.updated) counted[f] = d.updated;
  return { updated: at, files: counted, sources: out };
}

export const stalled = (h, now = new Date()) =>
  Object.entries(h?.sources || {}).filter(([, v]) => !v.ok && v.since && now - Date.parse(v.since) >= STALLED_DAYS * 864e5).map(([k, v]) => ({ key: k, name: k.split(':').slice(1).join(':'), ...v }));

async function main() {
  const files = {};
  for (const f of ['news', 'media', 'roads', 'air']) files[f] = await load(`${f}.json`);
  const prev = await load('health.json');
  const h = track(prev, rows(files, prev?.files), new Date(), files);
  await writeFile(data('health.json'), JSON.stringify(h));
  const bad = Object.values(h.sources).filter((v) => !v.ok).length, st = stalled(h);
  console.log(`health: ${Object.keys(h.sources).length} sources, ${bad} failing${st.length ? `; stalled over ${STALLED_DAYS} days: ${st.map((x) => x.name).join(', ')}` : ''}`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
