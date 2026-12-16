import { describe, it, expect } from 'vitest';
import { plain, ease, walkMins, sparse } from '../public/lib/transit-plain.js';

describe('transit-plain', () => {
  it('rates how easy getting around is', () => {
    expect(ease([])).toBe('none');
    expect(ease([{ x: { every: 8 } }])).toBe('great');
    expect(ease([{ x: { every: 18 } }, { x: null }])).toBe('ok');
    expect(ease([{ x: { every: 40 } }])).toBe('poor');
  });
  it('walk minutes', () => { expect(walkMins(0.4)).toBe(7); expect(walkMins(0)).toBe(1); });

  const routes = [{ kind: 'train', r: 'Mernda', x: { every: 16, pk: 7, last: '00:42', sun: { every: 20 } } },
    { kind: 'bus', r: '902', x: { every: 14, pk: 15, last: '23:55', sun: { every: 20 }, name: 'Chelsea - Airport West' } },
    { kind: 'bus', r: '559', x: { every: 23, sun: null } }];

  it('names the stations inside the suburb and the service on their lines', () => {
    const tp = { train: [{ name: 'Thomastown Station', km: 0.4, lines: ['Mernda'], in: true }, { name: 'Keon Park Station', km: 1.4, lines: ['Mernda'] }, { name: 'Lalor Station', km: 1.9, lines: ['Mernda'], in: true }], commute: { minutes: 37, from: 'Thomastown Station' } };
    expect(plain(tp, routes)).toEqual({
      ease: 'ok',
      stations: { inside: ['Thomastown', 'Lalor'], nearest: null },
      lines: [{ line: 'Mernda', every: 16, peak: 7, last: '00:42', sun: 20 }],
      ride: { kind: 'bus', r: '902', every: 14, peak: 15, last: '23:55', sun: 20, name: 'Chelsea → Airport West' },
      city: { minutes: 37, from: 'Thomastown' },
    });
  });
  it('falls back to the nearest station within 2 km when none is inside', () => {
    const p = plain({ train: [{ name: 'Keon Park Station', km: 1.4, lines: ['Mernda'] }] }, routes);
    expect(p.stations).toEqual({ inside: [], nearest: { name: 'Keon Park', km: 1.4 } });
    expect(p.lines.map((x) => x.line)).toEqual(['Mernda']);
  });
  it('leaves out a far station', () => expect(plain({ train: [{ name: 'X', km: 5 }] }, []).stations).toEqual({ inside: [], nearest: null }));
  it('marks a route with no Sunday service', () => expect(plain({}, [routes[2]]).ride.sun).toBe(0));
});

describe('sparse', () => {
  it('counts trips when they are an hour or more apart, else leaves "every N min"', () => {
    expect(sparse(150)).toBe(2);
    expect(sparse(90, 3)).toBe(2);
    expect(sparse(45)).toBe(null);
    expect(sparse(null)).toBe(null);
  });
});
