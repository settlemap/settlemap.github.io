// City of Casey's waste collection areas (CC BY 3.0, data.casey.vic.gov.au): for each suburb, the collection
// day of each area and which fortnight or three-week cycle recycling, garden (FOGO) and glass run on.
// "Monday: Recycling Week 2; Garden(FOGO) Week 1; Glass Week 3" -> { day: 'Monday', recycle: 2, green: 1, glass: 3 }.
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function parseZone(desc, day) {
  const d = DAYS.find((x) => x === day) || DAYS.find((x) => String(desc).startsWith(x));
  if (!d) return null;
  const wk = (re) => { const m = String(desc).match(re); return m ? Number(m[1]) : null; };
  return { day: d, recycle: wk(/Recycling Week (\d)/i), green: wk(/Garden[^;]*?Week (\d)/i), glass: wk(/Glass Week (\d)/i) };
}

/** records: [{ suburb, zonedesc, day }] -> { Suburb: [zone, ...] } with repeated zones dropped, days in week order. */
export function binsBySuburb(records) {
  const out = {};
  for (const r of records) {
    const z = parseZone(r.zonedesc, r.day), s = String(r.suburb || '').trim();
    if (!z || !s) continue;
    const list = (out[s] ||= []);
    if (!list.some((x) => JSON.stringify(x) === JSON.stringify(z))) list.push(z);
  }
  for (const l of Object.values(out)) l.sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || (a.recycle ?? 0) - (b.recycle ?? 0));
  return out;
}
