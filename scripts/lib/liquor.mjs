// Victorian liquor licences (Liquor Control Victoria, CC BY 4.0) summed per suburb: bottle shops, pubs, bars and
// clubs, late-night licences, and restaurants. Licensees are often private people, so no names are kept.
const GROUP = {
  'Packaged Liquor': ['bottle'], 'Late night (packaged liquor)': ['bottle', 'late'],
  General: ['venue'], 'On-Premises': ['venue'], 'Full Club': ['venue'], 'Restricted Club': ['venue'],
  'Late night (general)': ['venue', 'late'], 'Late night (on-premises)': ['venue', 'late'],
  'Restaurant and cafe': ['food'],
};

/** rows: arrays from the sheet; finds the header row itself (the file starts with a letterhead). */
export function liquorBySuburb(rows) {
  const h = rows.findIndex((r) => r.includes('Licence Category') && r.includes('Suburb'));
  if (h < 0) throw new Error('liquor: header row not found');
  const col = (n) => rows[h].indexOf(n), cat = col('Licence Category'), sub = col('Suburb'), pc = col('Postcode');
  const out = {};
  const add = (k, g) => { const o = (out[k] ||= { bottle: 0, venue: 0, late: 0, food: 0 }); for (const x of g) o[x]++; };
  let n = 0;
  for (const r of rows.slice(h + 1)) {
    const g = GROUP[String(r[cat] || '').trim().replace(/ Licence$/, '')], name = String(r[sub] || '').trim().toUpperCase();
    if (!name) continue;
    n++;
    if (!g) continue;
    add(name, g); add(`${name}|${String(r[pc] || '').trim()}`, g);
  }
  return { n, suburbs: out };
}
