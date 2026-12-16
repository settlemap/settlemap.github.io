// One summary per council from the suburb records: its suburbs with a few headline figures each, people in
// total, and the council-level figures other files give (poker machines, liquor licences, EPA priority sites).
import { councilKey } from '../../public/lib/council-key.js';

export const councilSlug = (name) => councilKey(name).replace(/\s+/g, '-');

/** records: suburb records; extra: { pokies, liquor, psr } as written by their scripts (any may be null). */
export function councils(records, { pokies, liquor, psr } = {}) {
  const by = new Map();
  for (const r of records) {
    const name = r.civic?.council; if (!name) continue;
    const c = by.get(name) || by.set(name, { name, slug: councilSlug(name), region: r.civic.stateRegion || '', suburbs: [] }).get(name);
    const cr = r.answers?.crime;
    const nm = r.name.toUpperCase(), twin = r.postcode && r.id.endsWith(`-${r.postcode}`), lq = liquor?.suburbs?.[twin ? `${nm}|${r.postcode}` : nm];
    c.suburbs.push({ id: r.id, name: r.name, pop: r.pop?.value ?? null, crimePct: cr?.percentile ?? null, rent: r.renting?.median ?? null,
      house: r.sales?.house?.median ?? null, liquor: lq || null, centre: r.centre || null });
  }
  return [...by.values()].map((c) => {
    c.suburbs.sort((a, b) => a.name.localeCompare(b.name));
    c.pop = c.suburbs.reduce((s, x) => s + (x.pop || 0), 0);
    c.liquor = c.suburbs.reduce((s, x) => { for (const k of ['bottle', 'venue', 'late', 'food']) s[k] += x.liquor?.[k] || 0; return s; }, { bottle: 0, venue: 0, late: 0, food: 0 });
    c.pokies = pokies?.councils?.[councilKey(c.name)] || null;
    c.psr = (psr?.sites || []).filter((p) => councilKey(p.council) === councilKey(c.name));
    return c;
  }).sort((a, b) => a.name.localeCompare(b.name));
}
