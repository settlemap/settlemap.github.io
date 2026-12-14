import { describe, it, expect } from 'vitest';
import { spotUrl, spotAnswers, nearest, walkMin, km } from '../public/lib/spot.js';

describe('spot check', () => {
  it('asks Vicmap Planning about one point', () => {
    const u = spotUrl('plan_overlay', [-37.8, 145.1]);
    expect(u).toContain('request=GetFeatureInfo');
    expect(u).toContain('query_layers=open-data-platform:plan_overlay');
    expect(u).toContain('bbox=145.09995,-37.80005,145.10005,-37.79995');
  });
  it('reads flood, bushfire, heritage and the zone', () => {
    const a = spotAnswers([{ scheme_code: 'LSIO' }, { scheme_code: 'HO' }], [{ zone_code: 'GRZ1' }], []);
    expect(a).toMatchObject({ flood: ['LSIO'], bushfire: false, heritage: true, landslip: false, airport: false, zone: 'GRZ1', kind: 'res' });
    expect(spotAnswers([], [{ zone_code: 'UFZ' }], [{}])).toMatchObject({ flood: ['UFZ'], bushfire: true, kind: 'floodway' });
    expect(spotAnswers(null, null, null)).toMatchObject({ flood: null, bushfire: null, zone: null });
  });
  it('finds the nearest places and walking time', () => {
    const at = [-37.8, 145];
    const n = nearest([{ name: 'far', at: [-37.81, 145] }, { name: 'near', at: [-37.801, 145] }, { name: 'none' }], at, 1);
    expect(n.map((x) => x.name)).toEqual(['near']);
    expect(km(at, [-37.809, 145])).toBeCloseTo(1, 1);
    expect(walkMin(1)).toBe(16);
    expect(walkMin(0)).toBe(1);
  });
});
