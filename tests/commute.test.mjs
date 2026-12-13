import { describe, it, expect } from 'vitest';
import { earliest, plainTuesday, servicesOn, secs, hhmm, stationName } from '../scripts/lib/commute.mjs';

describe('commute', () => {
  const c = (trip, from, to, dep, arr) => ({ trip, from, to, dep: secs(dep), arr: secs(arr) });
  const conns = [
    c('a', 'A', 'B', '08:00', '08:10'), c('b', 'B', 'C', '08:12', '08:20'), c('d', 'B', 'C', '08:15', '08:22'),
    c('e', 'A', 'B', '08:05', '08:11'), c('e', 'B', 'C', '08:11', '08:30'),
  ].sort((x, y) => x.dep - y.dep);
  it('finds the earliest arrival and counts changes', () => {
    expect(earliest(conns, 'A', 'C', secs('08:00'), { change: 60 })).toEqual({ departs: secs('08:00'), arrives: secs('08:20'), changes: 1 });
  });
  it('needs time to change trains', () => {
    expect(earliest(conns, 'A', 'C', secs('08:00'), {})).toEqual({ departs: secs('08:00'), arrives: secs('08:22'), changes: 1 });
  });
  it('is null when nothing runs', () => expect(earliest(conns, 'A', 'C', secs('09:00'))).toBeNull());
  it('picks a Tuesday free of exceptions', () => {
    expect(plainTuesday([], [{ date: '20261215' }], '20261211')).toBe('20261222');
  });
  it('applies calendar exceptions', () => {
    const cal = [{ service_id: 'W', tuesday: '1', start_date: '20261201', end_date: '20261231' }];
    expect([...servicesOn(cal, [{ service_id: 'X', date: '20261215', exception_type: '1' }], '20261215')]).toEqual(['W', 'X']);
  });
  it('formats times and station names', () => {
    expect(hhmm(secs('25:05:00'))).toBe('01:05');
    expect(stationName('Geelong Railway Station (Geelong)')).toBe('Geelong Station');
  });
});
