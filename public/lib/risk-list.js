// Every planning and hazard check for a place as one list, the way France's Géorisques reports an address:
// each risk is listed whether or not it applies, so "not affected" is said rather than left out.
const ORDER = [
  ['bushfire', (a) => a.bushfire, 'vic-bpa'],
  ['flood', (a) => a.flood, 'vicmap-planning'],
  ['BMO', (a) => a.planning?.items?.find((x) => x.key === 'BMO'), 'vicmap-planning'],
  ['EMO', (a) => a.planning?.items?.find((x) => x.key === 'EMO'), 'vicmap-planning'],
  ['noise', (a) => { const i = (a.planning?.items || []).filter((x) => x.key === 'MAEO' || x.key === 'AEO'); return i.length ? { status: i.some((x) => x.status === 'in') ? 'in' : i.every((x) => x.status === 'nodata') ? 'nodata' : 'out' } : null; }, 'vicmap-planning'],
  ['HO', (a) => a.planning?.items?.find((x) => x.key === 'HO'), 'vicmap-planning'],
];

/** answers -> [{ key, status: 'in' | 'out' | 'nodata', source }], affected first, in a fixed order otherwise. */
export function riskRows(answers = {}) {
  const rows = ORDER.map(([key, get, source]) => {
    const v = get(answers);
    return { key, status: v?.status === 'in' || v?.status === 'out' ? v.status : 'nodata', source };
  });
  return [...rows.filter((r) => r.status === 'in'), ...rows.filter((r) => r.status !== 'in')];
}
