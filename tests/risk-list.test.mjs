import { describe, it, expect } from 'vitest';
import { riskRows } from '../public/lib/risk-list.js';

describe('riskRows', () => {
  it('lists every check, affected first, and folds the two airport overlays into one', () => {
    const r = riskRows({ bushfire: { status: 'out' }, flood: { status: 'in' }, planning: { items: [{ key: 'MAEO', status: 'out' }, { key: 'AEO', status: 'in' }, { key: 'EMO', status: 'out' }, { key: 'HO', status: 'out' }, { key: 'BMO', status: 'nodata' }] } });
    expect(r.map((x) => `${x.key}:${x.status}`)).toEqual(['flood:in', 'noise:in', 'bushfire:out', 'BMO:nodata', 'EMO:out', 'HO:out']);
  });
  it('says no data when a check is missing', () => {
    expect(riskRows({}).every((x) => x.status === 'nodata')).toBe(true);
  });
});
