// Past bushfires near a suburb, from the DEECA Fire History layer (Vicmap open data, CC BY 4.0).
// Planned burns are left out; only firetype 'Bushfire'.

export const FIRE_RADIUS_M = 5000;
export const MAX_FIRES = 20;
export const BIG_HA = 100; // most records are grass fires under a hectare; big ones are always kept

/** WFS GeoJSON features -> [{ year, name, ha, date }], newest first. Season is the fire season's year. */
export function firesAnswer(features) {
  const list = (features || []).map((f) => f.properties || {}).filter((p) => p.season)
    .map((p) => ({ year: p.season, name: String(p.name || '').trim() || null, ha: p.area_ha != null ? Math.round(p.area_ha) : null, date: p.start_date ? String(p.start_date).slice(0, 10) : null }))
    .sort((a, b) => b.year - a.year || (b.ha ?? 0) - (a.ha ?? 0));
  const big = list.filter((x) => x.ha >= BIG_HA);
  const items = [...big, ...list.filter((x) => !(x.ha >= BIG_HA)).slice(0, Math.max(0, MAX_FIRES - big.length))].sort((a, b) => b.year - a.year || (b.ha ?? 0) - (a.ha ?? 0));
  return { status: list.length ? 'some' : 'none', radiusM: FIRE_RADIUS_M, count: list.length, bigCount: big.length, bigHa: BIG_HA, items, source: 'deeca-fire-history' };
}
