import { describe, it, expect } from 'vitest';
import { parseStops, transportAnswer } from '../scripts/lib/transport.mjs';

describe('transport', () => {
  it('keeps stations only, one per name', () => {
    const t = 'stop_id,stop_name,stop_lat,stop_lon\n1,"Preston Station",-37.7389,145.0006\n2,"Preston Station",-37.7390,145.0007\n3,"Preston Rail Replacement Bus Stop",-37.73,145.0\n4,"Bell St",-37.74,145.0';
    expect(parseStops(t, 'train')).toEqual([['Preston Station', -37.7389, 145.0006]]);
  });
  it('lists stations within 1.5 km and counts tram and bus stops within 1 km', () => {
    const r = transportAnswer([-37.7425, 145.0041], { train: [['Preston Station', -37.73886, 145.00058], ['Far Station', -37.9, 145]], tram: [['Stop #1', -37.7425, 145.01]], bus: [] });
    expect(r.train.map((x) => x.name)).toEqual(['Preston Station']);
    expect(r.tram.stops).toBe(1);
    expect(r.bus).toEqual({ stops: 0, nearest: null });
  });
});
