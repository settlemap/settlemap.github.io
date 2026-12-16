// Poker machine losses per council from the VGCCC's yearly density release (CC BY 4.0): money lost per adult
// and machines per 1,000 adults, with the state figure worked out from the same table.
import { councilKey } from '../../public/lib/council-key.js';

/** rows: the "Detail Data YYYY-YY" sheet as arrays. */
export function pokiesByCouncil(rows) {
  const h = rows.findIndex((r) => r[0] === 'LGA Name');
  if (h < 0) throw new Error('pokies: header not found');
  const head = rows[h].map((c) => String(c).trim()), col = (re) => head.findIndex((c) => re.test(c));
  const exp = col(/^Net Expenditure/), adults = col(/^Population \d{4}$/), per1000 = col(/^per 1,000 Adults/), perAdult = col(/^per Adult/);
  const list = rows.slice(h + 1).filter((r) => r[0] && Number.isFinite(r[exp]) && Number.isFinite(r[adults]) && /^(City|Shire|Rural City|Borough) of/.test(r[0]))
    .map((r) => ({ name: r[0], key: councilKey(r[0]), exp: Math.round(r[exp]), adults: Math.round(r[adults]), perAdult: Math.round(r[perAdult] || 0), per1000: Math.round((r[per1000] || 0) * 10) / 10 }));
  const withMachines = list.filter((x) => x.exp > 0).sort((a, b) => b.perAdult - a.perAdult);
  withMachines.forEach((x, i) => { x.rank = i + 1; });
  const tE = list.reduce((s, x) => s + x.exp, 0), tA = list.reduce((s, x) => s + x.adults, 0);
  return { state: { perAdult: Math.round(tE / tA), exp: tE }, ranked: withMachines.length, councils: Object.fromEntries(list.map((x) => [x.key, x])) };
}
