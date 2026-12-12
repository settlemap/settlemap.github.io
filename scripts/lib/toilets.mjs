// National Public Toilet Map CSV rows -> compact [lat, lng, name, town, state, hours, flags, id].
// flags bits: see TOILET_FLAGS (the app reads the same order).
export const TOILET_FLAGS = ['Accessible', 'BabyChange', 'DrinkingWater', 'Shower', 'DumpPoint', 'KeyRequired', 'PaymentRequired', 'ChangingPlaces'];
const yes = (v) => String(v).toLowerCase() === 'true';
export function parseCsv(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const head = rows.shift()?.map((h) => h.replace(/^﻿/, '').trim()) || [];
  return rows.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
const hoursOf = (s) => { const h = String(s || '').replace(/^OPEN:\s*/i, '').trim(); return /^24 hours$/i.test(h) ? '24h' : h.slice(0, 60); };
export function toiletList(rows) {
  const out = [];
  for (const r of rows) {
    const lat = +r.Latitude, lng = +r.Longitude;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat > -9 || lat < -45 || lng < 112 || lng > 155) continue;
    const flags = TOILET_FLAGS.reduce((m, k, i) => m | (yes(r[k]) ? 1 << i : 0), 0);
    out.push([Math.round(lat * 1e5) / 1e5, Math.round(lng * 1e5) / 1e5, (r.Name || '').trim(), (r.Town || '').trim(), (r.State || '').trim(), hoursOf(r.OpeningHours), flags, +r.FacilityID || 0]);
  }
  return out;
}
