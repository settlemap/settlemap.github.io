// Brisbane City Council "Food Safety Permits" rows -> compact list of businesses with a published Eat Safe rating.
// Only 3 to 5 stars are published (a business may choose to show them), so a missing business says nothing.
const tidy = (s) => String(s ?? '').replace(/\s+-\s*$/, '').replace(/\s+/g, ' ').trim();
export function eatSafeList(rows) {
  const seen = new Set(), out = [];
  for (const r of rows) {
    const stars = Number(r.eat_safe_rating);
    if (!(stars >= 1 && stars <= 5)) continue;
    const name = tidy(r.business_name), addr = tidy(r.business_address_line_1 || r.business_address), sub = tidy(r.business_address_suburb);
    if (!name) continue;
    const key = `${name}|${addr}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const kind = Array.isArray(r.permit_name) ? r.permit_name.map(tidy).filter(Boolean).join(', ') : tidy(r.permit_name);
    out.push([name, addr, sub, stars, kind]);
  }
  return out.sort((a, b) => a[0].localeCompare(b[0]));
}
