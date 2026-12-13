// What's near a suburb's centre, from Vicmap Features of Interest (CC BY 4.0): shops, libraries, pools, parks,
// playgrounds, police, fire and ambulance stations. Pure shaping; scripts/nearby.mjs does the lookups.
import { km } from '../../public/lib/labels.js';

export const NEARBY_RADIUS_M = 3000;
export const MAX_EACH = 3;
// feature_subtype -> our group.
export const GROUP = {
  'shopping centre': 'shops', 'shopping precinct': 'shops', 'library': 'libraries', 'swimming pool': 'pools', 'aquatic centre': 'pools',
  'park': 'parks', 'gardens': 'parks', 'playground': 'playgrounds', 'police station': 'police', 'fire station': 'fire', 'ambulance station': 'ambulance',
};

/** features: WFS GeoJSON with name_label + feature_subtype; at: [lat, lng]. Named only, nearest first, MAX_EACH per group. */
export function nearbyAnswer(features, at) {
  const out = {};
  const seen = new Set();
  const items = (features || []).map((f) => ({ g: GROUP[String(f.properties?.feature_subtype || '').toLowerCase()], name: String(f.properties?.name_label || '').trim(), at: f.geometry && [f.geometry.coordinates[1], f.geometry.coordinates[0]] }))
    .filter((x) => x.g && x.name && x.at && !/^unnamed/i.test(x.name))
    .map((x) => ({ ...x, km: Math.round(km(at, x.at) * 10) / 10 }))
    .sort((a, b) => a.km - b.km);
  for (const x of items) {
    const k = `${x.g}|${x.name.toLowerCase()}`;
    if (seen.has(k) || (out[x.g] ??= []).length >= MAX_EACH) continue;
    seen.add(k);
    out[x.g].push({ name: x.name, km: x.km, at: [+x.at[0].toFixed(5), +x.at[1].toFixed(5)] });
  }
  return { radiusM: NEARBY_RADIUS_M, ...out, source: 'vicmap-foi' };
}
