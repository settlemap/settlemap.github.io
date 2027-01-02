// What goes into the data-archive branch each run. Our own records (no one else keeps them) get one dated copy
// a day (the first run after midnight, so at most a day is ever lost); government files we read get one copy a month, so their history builds up too.
export const RECORDS = ['dz-history-vic.json', 'road-history-vic.json', 'air-history-vic.json', 'fuel-history-vic.json', 'punctuality-vic.json', 'punctuality-lines-vic.json', 'news-council.json'];
export const MONTHLY = ['liquor-vic.json', 'pokies-vic.json', 'psr-vic.json', 'beaches-vic.json', 'disruptions-vic.json', 'firedanger-vic.json', 'air-epa-vic.json', 'rents-lga-vic.json', 'waste-vic.json', 'places-council.json', 'bins-casey.json'];

/**
 * have: Set of paths already in the archive; present: files in data/ this run; day: Melbourne YYYY-MM-DD.
 * Returns [from, to] copies. A dated or monthly copy is never overwritten once made.
 */
export function archivePlan({ have, present, day }) {
  const out = [], month = day.slice(0, 7), base = (f) => f.replace(/\.json$/, '');
  for (const f of RECORDS) {
    if (!present.has(f)) continue;
    if (!have.has(`records/${base(f)}/${day}.json`)) out.push([f, `records/${base(f)}/${day}.json`]);
  }
  for (const f of MONTHLY) if (present.has(f) && !have.has(`monthly/${base(f)}/${month}.json`)) out.push([f, `monthly/${base(f)}/${month}.json`]);
  return out;
}
