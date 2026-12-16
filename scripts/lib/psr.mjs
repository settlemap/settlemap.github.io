// EPA Victoria's Priority Sites Register (CC BY 4.0): land where EPA has issued a notice because pollution
// needs managing or cleaning up. Kept: where it is, what it was, and what EPA requires.
export function psrSites(geojson) {
  return (geojson?.features || []).map((f) => {
    const p = f.properties || {}, [lng, lat] = f.geometry?.coordinates || [];
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { at: [Math.round(lat * 1e5) / 1e5, Math.round(lng * 1e5) / 1e5], what: String(p.psr_description || '').trim(),
      need: /clean|assess/i.test(p.psr_management || '') ? 'clean' : 'manage', council: String(p.municipality || '').trim(), addr: String(p.address || '').replace(/,?\s*Australia$/i, '').replace(/,?\s*(Victoria|VIC)?,?\s*\d{4}$/i, '').trim(), notice: String(p.notice_number || '').trim() };
  }).filter(Boolean);
}
