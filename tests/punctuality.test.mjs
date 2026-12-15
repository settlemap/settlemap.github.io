import { describe, it, expect } from 'vitest';
import { sample, addSample, summary, routeKey, isPeak, melbNow, bandOf, p90, KEEP, addOdd } from '../scripts/lib/punctuality.mjs';

const names = { 'aus:vic:vic-02-MDD:': 'Mernda' };
const key = (rid) => routeKey(rid, names);
const trip = (rid, seq, delay, rel) => ({ tripUpdate: { trip: { routeId: rid, scheduleRelationship: rel }, stopTimeUpdate: [{ stopSequence: seq, arrival: { delay } }] } });

describe('routeKey', () => {
  it('names trams by number and trains from the timetable', () => {
    expect(key('aus:vic:vic-03-86:')).toBe('tram:86');
    expect(key('aus:vic:vic-02-MDD:')).toBe('train:Mernda');
    expect(key('aus:vic:vic-02-XYZ:')).toBe(null);
    expect(key('aus:vic:vic-04-901:')).toBe(null);
    expect(routeKey('vic:18903:_:H:aus', names, '18-903--1-MF7-903770')).toBe('bus:903');
    expect(routeKey('vic:58G01:_:H:aus', names, '58-G01--1-x')).toBe(null);
  });
});

describe('sample', () => {
  it('counts running trips, late ones and cancellations; trips not yet left are skipped', () => {
    const s = sample([trip('aus:vic:vic-02-MDD:', 5, 299), trip('aus:vic:vic-02-MDD:', 9, 300), trip('aus:vic:vic-02-MDD:', 1, 0),
      trip('aus:vic:vic-02-MDD:', 3, 0, 'CANCELED')], 'train', key);
    expect(s).toEqual({ 'train:Mernda': [2, 1, 1, 0, 0, 2, 0, 0, 0] }); // 4:59 and exactly 5:00 both fall in ≤5 min
  });
  it('uses 6 minutes for trams', () => {
    expect(sample([trip('aus:vic:vic-03-86:', 4, 359), trip('aus:vic:vic-03-86:', 4, 360)], 'tram', key)).toEqual({ 'tram:86': [2, 1, 0, 0, 0, 0, 2, 0, 0] });
  });
});

describe('p90', () => {
  it('reads the edge 9 trips in 10 stay within', () => {
    expect(p90([5, 3, 1, 1, 0, 0])).toBe(5); expect(p90([9, 0, 0, 0, 0, 1])).toBe(1); expect(p90([1, 0, 0, 0, 0, 9])).toBe(null); expect(p90([0, 0, 0, 0, 0, 0])).toBe(undefined);
  });
});

describe('bus', () => {
  it('reads the route from the trip id and drops impossible delays', () => {
    const b = (d) => ({ tripUpdate: { trip: { routeId: 'vic:18903:_:H:aus', tripId: '18-903--1-MF7-1' }, stopTimeUpdate: [{ stopSequence: 9, arrival: { delay: d } }] } });
    expect(sample([b(400), b(100), b(5106)], 'bus', (r, t) => routeKey(r, names, t))).toEqual({ 'bus:903': [2, 1, 0, 0, 1, 0, 1, 0, 0] });
  });
});

describe('store', () => {
  it('sums samples by time of week and month, keeps 28 days, and summarises', () => {
    const st = {};
    for (let i = 0; i < 30; i++) addSample(st, { day: `2026-11-${String(i + 1).padStart(2, '0')}`, band: 'am' }, { 'tram:86': [10, 1, 0, 6, 2, 1, 1, 0, 0] });
    addSample(st, { day: '2026-11-30', band: 'we' }, { 'tram:86': [10, 5, 1, 2, 2, 1, 3, 2, 0] });
    expect(Object.keys(st.days)).toHaveLength(KEEP);
    const s = summary(st)['tram:86'];
    expect(s.n).toBe(290); expect(s.days).toBe(28);
    expect(s.bands).toEqual({ am: { on: 90, p90: 5 }, pm: null, wd: null, we: null }); // weekend: only 10 trips, under MIN_N
    expect(s.p90).toBe(10); // the weekend's late trips push the whole period past 5
    expect(s.on).toBe(Math.round(100 * (1 - 32 / 290)));
    expect(s.cancel).toBe(0.3);
    expect(s.months).toEqual({ '2026-11': Math.round(100 * (1 - 35 / 310)) }); // the month keeps all 31 samples
  });
  it('knows the times of week and Melbourne time', () => {
    expect(bandOf(1, 8)).toBe('am'); expect(bandOf(5, 17)).toBe('pm'); expect(bandOf(3, 12)).toBe('wd'); expect(bandOf(6, 8)).toBe('we'); expect(bandOf(0, 17)).toBe('we');
    expect(isPeak(1, 8)).toBe(true); expect(isPeak(6, 8)).toBe(false);
    expect(melbNow(Date.parse('2026-12-15T02:54:00Z'))).toEqual({ day: '2026-12-15', dow: 2, hour: 13 });
  });
});

describe('very late trips are kept for checking', () => {
  it('collects trips over 20 minutes and keeps the newest', () => {
    const odd = [];
    const e = (d, seq = 3) => ({ tripUpdate: { trip: { routeId: 'r', tripId: 't' + d }, stopTimeUpdate: [{ stopSequence: seq, arrival: { delay: d } }] } });
    sample([e(60), e(1500), e(1201)], 'train', () => 'train:X', odd);
    expect(odd).toEqual([['train:X', 25, 't1500'], ['train:X', 20, 't1201']]);
    const store = {};
    addOdd(store, 'a', odd, 3); addOdd(store, 'b', [['train:Y', 30, 'z']], 3);
    expect(store.odd).toEqual([['a', 'train:X', 20, 't1201'], ['b', 'train:Y', 30, 'z']].slice(-3).length === 2 ? [['a', 'train:X', 25, 't1500'], ['a', 'train:X', 20, 't1201'], ['b', 'train:Y', 30, 'z']] : []);
  });
});
