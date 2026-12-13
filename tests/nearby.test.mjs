import { describe, it, expect } from 'vitest';
import { nearbyAnswer } from '../scripts/lib/nearby.mjs';

describe('nearbyAnswer', () => {
  const f = (name, sub, lat, lng) => ({ properties: { name_label: name, feature_subtype: sub }, geometry: { coordinates: [lng, lat] } });
  it('groups named features, nearest first, three each, no duplicates', () => {
    const r = nearbyAnswer([
      f('Far Park', 'park', -37.83, 145.12), f('Near Park', 'park', -37.8201, 145.12), f('Near Park', 'park', -37.8202, 145.12),
      f('Unnamed', 'park', -37.82, 145.12), f('Box Hill Library', 'library', -37.819, 145.128), f('X', 'telephone exchange', -37.82, 145.12),
      f('P1', 'park', -37.821, 145.12), f('P2', 'park', -37.822, 145.12),
    ], [-37.82, 145.12]);
    expect(r.parks.map((x) => x.name)).toEqual(['Near Park', 'P1', 'P2']);
    expect(r.libraries[0].name).toBe('Box Hill Library');
    expect(r.source).toBe('vicmap-foi');
  });
});
