// The figures a suburb page shows that can be compared across suburbs, one short array per suburb, so the home
// map can colour, rank and label every suburb by any of them without loading 2,800 suburb files.
// Order matters: public/lib/metrics.js reads the same positions. null = no figure for that suburb.
// The six universities people commute to (content/commute-destinations.json): minutes by public transport.
export const UNI_KEYS = ['unimelb', 'monash', 'rmit', 'deakin', 'latrobe', 'swinburne'];
export const METRIC_KEYS = ['house', 'unit', 'rent', 'cbd', 'train', 'ed', 'edWait', 'green', 'road', 'income', 'age', 'rented', ...UNI_KEYS];

const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const r2 = (v) => (v == null ? null : Math.round(v * 100) / 100);
// A share outside 0–1 is a counting artefact (tiny Census counts are randomly adjusted), not a figure.
const share = (v) => (v == null || v < 0 || v > 1 ? null : r2(v));

export function suburbMetrics(rec) {
  if (!rec) return null;
  const cbd = (rec.commute?.to || []).find((t) => t.id === 'cbd');
  const trains = (rec.transport?.train || []).map((t) => n(t.km)).filter((v) => v != null);
  const road = rec.noise ? (n(rec.noise.mainRoadShare) ?? 0) + (n(rec.noise.freewayShare) ?? 0) : null;
  return [
    n(rec.sales?.house?.median), n(rec.sales?.unit?.median), n(rec.renting?.median),
    n(cbd?.min), trains.length ? Math.min(...trains) : null,
    n(rec.health?.nearestEd?.km), n(rec.health?.nearestEd?.medianStayMin),
    share(n(rec.green?.openSpaceShare)), r2(rec.noise ? Math.min(1, road) : null),
    n(rec.people?.weeklyIncome), n(rec.people?.medianAge), share(n(rec.people?.rentedShare)),
    ...UNI_KEYS.map((id) => n((rec.commute?.to || []).find((t) => t.id === id)?.min)),
  ];
}
