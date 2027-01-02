// Which live data files are older than they should be. Each limit is a few update cycles of its job in
// scripts/update.mjs, so one failed run or a slow source does not raise an alarm; a stuck one does.
const H = 3600e3, D = 24 * H;
export const LIMITS = {
  'news.json': 3 * H, 'roads.json': 3 * H, 'disruptions-vic.json': 3 * H, 'punctuality-lines-vic.json': 3 * H,
  'quakes.json': 6 * H, 'hotspots.json': 6 * H, 'air.json': 8 * H, 'firedanger-vic.json': 8 * H, 'air-epa-vic.json': 8 * H, 'fuel-vic.json': 24 * H,
  'cool-vic.json': 3 * D, 'photos-vic.json': 0, 'stats.json': 21 * D, 'rents.json': 21 * D, 'suburbs/vic/index.json': 0,
  'hospitals.json': 70 * D, 'schools-vic.json': 70 * D, 'transport-vic.json': 70 * D, 'lines-vic.json': 70 * D, 'area-vic.json': 70 * D,
};

/**
 * results: { file: { updated?: ISO string, error?: string } } -> problems [{ file, why, age? }], worst first.
 * A limit of 0 means "must load", without an age check (the file carries no date).
 */
export function problems(results, now = Date.now(), limits = LIMITS) {
  const out = [];
  for (const [file, max] of Object.entries(limits)) {
    const r = results[file];
    if (!r || r.error) { out.push({ file, why: `could not load (${r?.error || 'missing'})` }); continue; }
    if (!max) continue;
    const t = Date.parse(r.updated || '');
    if (!Number.isFinite(t)) { out.push({ file, why: 'no "updated" date' }); continue; }
    const age = now - t;
    if (age > max) out.push({ file, why: `last updated ${Math.round(age / H)} h ago (limit ${Math.round(max / H)} h)`, age });
  }
  return out.sort((a, b) => (b.age ?? Infinity) - (a.age ?? Infinity));
}
