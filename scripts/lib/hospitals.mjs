// Helpers for the AIHW MyHospitals API.

// The newest dataset of a measure that covers all patients (not one triage category or admitted group).
// Walks dataset ids from the newest and stops once it passes the newest reporting year.
export async function latestAll(items, dataset) {
  const ids = [...new Set(items.map((x) => x.data_set_id))].sort((a, b) => b - a);
  let newestEnd = null;
  for (const id of ids.slice(0, 40)) {
    const d = await dataset(id);
    const end = d.reporting_end_date, name = d.reported_measure_summary?.reported_measure_name || '';
    newestEnd ??= end;
    if (end < newestEnd) break;
    if (/^all\b/i.test(name)) return { id, start: d.reporting_start_date, end, name };
  }
  return null;
}

const STATES = new Set(['NSW', 'VIC', 'QLD', 'SA', 'WA', 'TAS', 'ACT', 'NT']);
// Open public hospitals that report ED figures: [{ c, n, st, at: [lat, lon], med, in4 }].
export function hospitalList(units, values) {
  const out = [];
  for (const u of units) {
    const v = values[u.reporting_unit_code];
    // The unit list also carries Local Hospital Networks (type LHN) despite the filter: hospitals only.
    if (!v || u.closed || u.private || u.latitude == null || u.reporting_unit_type?.reporting_unit_type_code !== 'H') continue;
    const st = (u.mapped_reporting_units || []).map((m) => String(m.mapped_reporting_unit?.reporting_unit_code || '').toUpperCase()).find((c) => STATES.has(c)); // codes come as 'NSW' but also 'Vic', 'Qld'
    if (!st) continue;
    out.push({ c: u.reporting_unit_code, n: u.reporting_unit_name, st, at: [+u.latitude.toFixed(5), +u.longitude.toFixed(5)], ...v });
  }
  return out.sort((a, b) => (a.n > b.n ? 1 : -1));
}
