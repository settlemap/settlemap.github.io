import { describe, it, expect } from 'vitest';
import { sample, addSample, summary, routeKey, isPeak, melbNow, KEEP } from '../scripts/lib/punctuality.mjs';

const names = { 'aus:vic:vic-02-MDD:': 'Mernda' };
const key = (rid) => routeKey(rid, names);
const trip = (rid, seq, delay, rel) => ({ tripUpdate: { trip: { routeId: rid, scheduleRelationship: rel }, stopTimeUpdate: [{ stopSequence: seq, arrival: { delay } }] } });

describe('routeKey', () => {
  it('names trams by number and trains from the timetable', () => {
    expect(key('aus:vic:vic-03-86:')).toBe('tram:86');
    expect(key('aus:vic:vic-02-MDD:')).toBe('train:Mernda');
    expect(key('aus:vic:vic-02-XYZ:')).toBe(null);
    expect(key('aus:vic:vic-04-901:')).toBe(null);
  });
});

describe('sample', () => {
  it('counts running trips, late ones and cancellations; trips not yet left are skipped', () => {
    const s = sample([trip('aus:vic:vic-02-MDD:', 5, 299), trip('aus:vic:vic-02-MDD:', 9, 300), trip('aus:vic:vic-02-MDD:', 1, 0),
      trip('aus:vic:vic-02-MDD:', 3, 0, 'CANCELED')], 'train', key);
    expect(s).toEqual({ 'train:Mernda': [2, 1, 1] });
  });
  it('uses 6 minutes for trams', () => {
    expect(sample([trip('aus:vic:vic-03-86:', 4, 359), trip('aus:vic:vic-03-86:', 4, 360)], 'tram', key)).toEqual({ 'tram:86': [2, 1, 0] });
  });
});

describe('store', () => {
  it('sums samples into peak and other, keeps 28 days, and summarises', () => {
    const st = {};
    for (let i = 0; i < 30; i++) addSample(st, { day: `2026-11-${String(i + 1).padStart(2, '0')}`, peak: true }, { 'tram:86': [10, 1, 0] });
    addSample(st, { day: '2026-11-30', peak: false }, { 'tram:86': [10, 5, 1] });
    expect(Object.keys(st.days)).toHaveLength(KEEP);
    const s = summary(st.days)['tram:86'];
    expect(s.n).toBe(290); expect(s.days).toBe(28);
    expect(s.pk).toBe(90); expect(s.on).toBe(Math.round(100 * (1 - 32 / 290)));
    expect(s.cancel).toBe(0.3);
  });
  it('knows peak hours and Melbourne time', () => {
    expect(isPeak(1, 8)).toBe(true); expect(isPeak(1, 9)).toBe(false); expect(isPeak(6, 8)).toBe(false); expect(isPeak(5, 18)).toBe(true);
    expect(melbNow(Date.parse('2026-12-15T02:54:00Z'))).toEqual({ day: '2026-12-15', dow: 2, hour: 13 });
  });
});
