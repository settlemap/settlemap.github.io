import { describe, it, expect } from 'vitest';
import { lineDelays, liveAlerts } from '../scripts/lib/live-transit.mjs';

const names = { 'aus:vic:vic-02-MDD:': 'Mernda' };
const trip = (rid, seq, delay, rel) => ({ tripUpdate: { trip: { routeId: rid, scheduleRelationship: rel }, stopTimeUpdate: [{ stopSequence: seq, arrival: { delay } }] } });

describe('lineDelays', () => {
  it('gives running trips, late ones, cancellations and the middle delay', () => {
    const d = lineDelays([trip('aus:vic:vic-02-MDD:', 4, 60), trip('aus:vic:vic-02-MDD:', 4, 420), trip('aus:vic:vic-02-MDD:', 4, 180), trip('aus:vic:vic-02-MDD:', 1, 0), trip('aus:vic:vic-02-MDD:', 2, 0, 'CANCELED')], 'train', names);
    expect(d).toEqual({ 'train:Mernda': { n: 3, late: 1, cancel: 1, mid: 3 } });
  });
  it('never reports a negative delay for trains running early', () => {
    expect(lineDelays([trip('aus:vic:vic-03-86:', 5, -120)], 'tram', names)['tram:86'].mid).toBe(0);
  });
});

describe('liveAlerts', () => {
  const now = 1_800_000_000;
  const al = (period, routes = ['aus:vic:vic-02-MDD:']) => ({ alert: { activePeriod: period, headerText: { translation: [{ text: ' Buses replace trains ' }] }, informedEntity: routes.map((routeId) => ({ routeId })) } });
  it('keeps alerts on now, with their lines', () => {
    expect(liveAlerts([al([{ start: now - 60, end: now + 3600 }], ['aus:vic:vic-02-MDD:', 'aus:vic:vic-03-86:'])], now, names))
      .toEqual([{ lines: ['train:Mernda', 'tram:86'], title: 'Buses replace trains', until: new Date((now + 3600) * 1000).toISOString(), link: 'https://www.ptv.vic.gov.au/disruptions/' }]);
  });
  it('drops future, finished, long-standing and unplaced alerts', () => {
    expect(liveAlerts([al([{ start: now + 60, end: now + 120 }]), al([{ start: now - 200 * 86400 }]), al([], ['x'])], now, names)).toEqual([]);
  });
});

import { lineNow } from '../public/lib/live-transit.js';
describe('lineNow', () => {
  it('calls a line late when 30% or more of its running trips are late', () => {
    expect(lineNow({ lines: { a: { n: 10, late: 3, cancel: 0, mid: 4 } } }, 'a')).toEqual({ state: 'late', mid: 4, cancel: 0 });
    expect(lineNow({ lines: { a: { n: 10, late: 1, cancel: 1, mid: 1 } } }, 'a')).toEqual({ state: 'ok', mid: 1, cancel: 1 });
    expect(lineNow({ lines: { a: { n: 1, late: 0, cancel: 3, mid: 0 } } }, 'a').state).toBe('cancel');
    expect(lineNow(null, 'a')).toBe(null);
  });
});
