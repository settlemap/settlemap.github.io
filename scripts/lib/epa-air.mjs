// EPA Victoria Environment Monitoring API (CC BY 4.0): current readings and health advice for every air site.
// Kept per site: where it is, and PM2.5 (the particles from smoke and traffic that matter most for health)
// as the latest 1-hour and 24-hour averages with EPA's own advice word and colour.

// The API's sample puts [lat, lng] in a GeoJSON point, which is [lng, lat] by the standard: read by value instead.
const latLng = (c) => {
  if (!Array.isArray(c) || c.length < 2 || !c.every(Number.isFinite)) return null;
  const [a, b] = c;
  return a < 0 && b > 100 ? [a, b] : b < 0 && a > 100 ? [b, a] : null;
};
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const latest = (p, series) => {
  const rs = p?.timeSeriesReadings?.find((t) => t.timeSeriesName === series)?.readings || [];
  const x = [...rs].filter((r) => Number.isFinite(r.averageValue)).sort((m, n) => String(n.until).localeCompare(String(m.until)))[0];
  return x ? { v: Math.round(x.averageValue * 10) / 10, advice: x.healthAdvice || null, until: x.until || null } : null;
};
const isPm25 = (n) => /^PM2\.?5$/i.test(String(n || '').replace(/\s/g, ''));

/** AllSiteParametersResponse -> [{ id, name, at, pm1h, pm24h, advice, color, until }] for sites with a PM2.5 reading. */
export function epaSites(json) {
  const out = [];
  for (const s of json?.records || []) {
    const at = latLng(s.geometry?.coordinates), p = (s.parameters || []).find((x) => isPm25(x.name));
    const pm1h = latest(p, '1HR_AV'), pm24h = latest(p, '24HR_AV');
    if (!at || !s.siteName || (!pm1h && !pm24h)) continue;
    const h = (s.siteHealthAdvices || []).find((x) => isPm25(x.healthParameter)) || null;
    out.push({ id: s.siteID, name: String(s.siteName).trim(), at: at.map(r4), pm1h: pm1h?.v ?? null, pm24h: pm24h?.v ?? null,
      advice: h?.healthAdvice || pm1h?.advice || null, color: /^#[0-9a-f]{6}$/i.test(h?.healthAdviceColor || '') ? h.healthAdviceColor : null,
      until: h?.until || pm1h?.until || null });
  }
  return out;
}
