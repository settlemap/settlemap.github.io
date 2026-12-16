// Shared wording for council-level figures, used by the built council pages and the suburb page script.
const fill = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');

/** "2023-2024" → "2023-24". */
export const fyShort = (fy) => String(fy || '').replace(/^(\d{4})-\d{2}(\d{2})$/, '$1-$2');

/**
 * A council's bins from waste-vic.json, worded for a reader: one [bin, how often] row per bin the council
 * collects, then rubbish per person and the recycled share, each against Victoria. W: the `co` strings.
 */
export function wasteView(w, W) {
  const rows = ['waste', 'recycle', 'organics', 'glass'].filter((k) => w.freq?.[k])
    .map((k) => [W.binKinds[k === 'organics' && !w.fogo ? 'organicsG' : k], W.fq[binFreq(w.freq[k])] || String(w.freq[k]).toLowerCase()]);
  const lines = [];
  if (w.kg != null) lines.push(fill(W.wKg, { k: w.kg, fy: fyShort(w.fy), s: w.state?.kg ?? '—' }));
  if (w.diverted != null) lines.push(fill(w.divertedAgo != null ? W.wDiv : W.wDiv0, { d: w.diverted, s: w.state?.diverted ?? '—', b: fyShort(w.back), a: w.divertedAgo }));
  return { rows, lines };
}

/**
 * Councils fill in how often a bin is collected in their own words: "4 weekly, 13 times per year", "Every 8 weeks",
 * "weekly until the 08/04/2024 changed to fortnightly service". -> one of the wording keys (Weekly, Fortnightly,
 * Monthly, Four-weekly, Eight-weekly, Twice-monthly), or the text as given when it is none of them.
 */
export function binFreq(raw) {
  let x = String(raw ?? '').trim();
  const now = /changed to (\w+)/i.exec(x); if (now) x = now[1]; // the current service, not the old one
  x = x.toLowerCase();
  if (/^weekly$/.test(x)) return 'Weekly';
  if (/^fortnightly$/.test(x)) return 'Fortnightly';
  if (/^monthly$/.test(x)) return 'Monthly';
  if (/^(4 weekly|every 4 weeks|four-weekly)\b/.test(x)) return 'Four-weekly';
  if (/^(3 weekly|every 3 weeks|three-weekly)\b/.test(x)) return 'Three-weekly';
  if (/^every 8 weeks$/.test(x)) return 'Eight-weekly'; // "bimonthly" can mean either; left as written
  if (/^first and third \w+ of each month$/.test(x)) return 'Twice-monthly';
  return raw;
}

/** Unique weekdays, in week order, from Casey's collection areas for one suburb. */
export function binDays(zones) {
  const order = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  return order.filter((d) => (zones || []).some((z) => z.day === d));
}

/** The affordable-lettings line and its note, or null. a: { pct, n, ago }; all: rents-lga-vic.json's `affordable`;
 * period formats "Jun 2026" for the page's language. */
export function affLines(a, all, W, period = (p) => p) {
  if (a?.pct == null) return null;
  return [fill(W.aff, { p: a.pct, n: a.n ?? '—', s: all?.state?.pct ?? '—', a: a.ago ?? '—' }), fill(W.affNote, { q: period(all?.period || '') })];
}
