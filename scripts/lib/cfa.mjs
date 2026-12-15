// CFA's Total Fire Ban and Fire Danger Rating forecast feed (RSS, CC BY 4.0): one item per day, each with every
// fire district's ban status and rating as lines of "District: VALUE". CFA asks that its text is not changed,
// so the values are kept as published (the page adds a translation beside them, never instead of them).
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/** "Tuesday, 15 December 2026" -> '2026-12-15', or null. */
export function cfaDate(title) {
  const m = /(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/.exec(title || ''), mo = m && MONTHS.indexOf(m[2].toLowerCase());
  return m && mo >= 0 ? `${m[3]}-${String(mo + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
}

/** Feed XML -> [{ date, tfb: { CENTRAL: false, ... }, fdr: { CENTRAL: 'MODERATE', ... } }], districts upper case as in Vicmap. */
export function parseCfa(xml) {
  const out = [];
  for (const [, item] of String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const date = cfaDate((/<title>([\s\S]*?)<\/title>/.exec(item) || [])[1]);
    const desc = unesc((/<description>([\s\S]*?)<\/description>/.exec(item) || [])[1] || '');
    if (!date || !desc) continue;
    // The ban lines come first, the ratings after "Fire Danger Ratings".
    const [banPart, fdrPart = ''] = desc.split(/Fire Danger Ratings/i);
    const lines = (part) => [...part.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '\n').matchAll(/^\s*([A-Za-z][A-Za-z ]+?):\s*(.+?)\s*$/gm)]
      .filter(([, k]) => !/forecast issued/i.test(k)).map(([, k, v]) => [k.trim().toUpperCase(), v.trim()]);
    const tfb = Object.fromEntries(lines(banPart).map(([k, v]) => [k, /^YES/i.test(v)]));
    const fdr = Object.fromEntries(lines(fdrPart).map(([k, v]) => [k, v.toUpperCase()]));
    if (Object.keys(tfb).length || Object.keys(fdr).length) out.push({ date, tfb, fdr });
  }
  return out;
}
