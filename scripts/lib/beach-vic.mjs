// EPA Victoria's Beach Report sample results (CC BY 4.0), one record per beach with its latest samples.
// Excel stores sample times as serial days in Melbourne local time.
const melbIso = (serial) => {
  const ms = Math.round((serial - 25569) * 864e5), d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
};

/** rows: the Beach_Report sheet; meta: the site_metadata sheet. keep: samples kept per beach, newest first. */
export function beachSites(rows, meta, keep = 6) {
  const by = new Map();
  for (const r of rows) {
    const id = r['Site ID'], v = Number(r['Enterococci value (orgs/100 mL)']), t = r['Sample datetime'];
    if (!id || !Number.isFinite(v) || typeof t !== 'number') continue;
    (by.get(id) || by.set(id, []).get(id)).push({ at: melbIso(t), v, q: r['Enterococci qualifier'] === '<' ? '<' : r['Enterococci qualifier'] === '>' ? '>' : '' });
  }
  return meta.filter((m) => by.has(m.site_ID) && Number.isFinite(m.latitude)).map((m) => ({
    id: m.site_ID, name: m.site_name, at: [Math.round(m.latitude * 1e5) / 1e5, Math.round(m.longitude * 1e5) / 1e5],
    s: by.get(m.site_ID).sort((a, b) => b.at.localeCompare(a.at)).slice(0, keep),
  }));
}
