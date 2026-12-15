import { describe, it, expect } from 'vitest';
import { span, kindOf, simplify, findStation, plainStation, disruptions } from '../scripts/lib/disruption.mjs';

const WER = ['Flinders Street', 'Southern Cross', 'North Melbourne', 'South Kensington', 'Footscray', 'Seddon', 'Yarraville', 'Spotswood', 'Newport', 'Laverton', 'Werribee']
  .map((n, i) => ({ c: `vic:rail:${i}`, n }));

describe('disruption', () => {
  it('reads the stretch from the headline', () => {
    expect(span({ title: 'Planned work: Buses replace trains between North Melbourne and Newport' }, WER)).toEqual({ a: 2, b: 8, how: 'title' });
    expect(span({ title: 'Planned work: Buses replace trains from Werribee to Newport' }, WER)).toEqual({ a: 8, b: 10, how: 'title' });
  });
  it('prefers the longer name (North Melbourne, not Melbourne)', () => {
    expect(findStation('North Melbourne', [{ n: 'Melbourne' }, { n: 'North Melbourne' }])).toBe(1);
  });
  it('falls back to the stations PTV listed', () => {
    expect(span({ title: 'Night works', stops: ['vic:rail:5', 'vic:rail:3', 'vic:rail:7'] }, WER)).toEqual({ a: 3, b: 7, how: 'stops' });
    expect(span({ title: 'Car park closure', stops: ['vic:rail:4'] }, WER)).toEqual({ a: 4, b: 4, how: 'one' });
  });
  it('does not guess when nothing on the line is named', () => {
    expect(span({ title: 'Major delays' }, WER)).toBeNull();
  });
  it('names the kind of change from PTV words', () => {
    expect(kindOf('Buses replace trains between A and B')).toBe('bus');
    expect(kindOf('Major delays: police activity')).toBe('delay');
    expect(kindOf('Trains suspended')).toBe('stop');
    expect(kindOf('Greensborough Station car park closure')).toBe('station');
    expect(kindOf('Night works between Moorabbin and Frankston')).toBe('works');
  });
  it('simplifies a line but keeps its ends and corners', () => {
    const pts = [[0, 0], [1, 0.00001], [2, 0], [2, 1], [2, 2]];
    expect(simplify(pts, 0.001)).toEqual([[0, 0], [2, 0], [2, 2]]);
  });
  it('strips Station from names', () => {
    expect(plainStation('Flinders Street Station')).toBe('Flinders Street');
    expect(plainStation('Southern Cross Railway Station')).toBe('Southern Cross');
  });
});

describe('disruptions from the feed', () => {
  const now = 1_765_800_000;
  const lines = { Werribee: { stations: WER.map((s) => [s.c, s.n]) } };
  const rid = { 'aus:vic:vic-02-WER:': 'Werribee' };
  const al = (id, title, ie, per = []) => ({ id, alert: { headerText: { translation: [{ text: title }] }, informedEntity: ie, activePeriod: per } });
  it('turns an alert into a line, a kind and a stretch, replacement-bus routes included', () => {
    const [d] = disruptions([al(1, 'Buses replace trains between North Melbourne and Newport', [{ routeId: 'aus:vic:vic-02-WER-R:' }], [{ start: now - 60, end: now + 3600 }])], now, { rid, lines });
    expect(d).toMatchObject({ lines: ['train:Werribee'], kind: 'bus', now: true, spans: { Werribee: { a: 2, b: 8, how: 'title' } } });
  });
  it('keeps what starts soon, drops what ended and old open-ended changes', () => {
    const r = disruptions([
      al(1, 'Works from Newport to Werribee', [{ routeId: 'aus:vic:vic-02-WER:' }], [{ start: now + 3600, end: now + 7200 }]),
      al(2, 'Over', [{ routeId: 'aus:vic:vic-02-WER:' }], [{ start: now - 7200, end: now - 3600 }]),
      al(3, 'Stop moved', [{ routeId: 'aus:vic:vic-03-86:' }], [{ start: now - 200 * 86400 }]),
      al(4, 'Tram delays', [{ routeId: 'aus:vic:vic-03-86:' }]),
    ], now, { rid, lines });
    expect(r.map((x) => [x.id, x.now])).toEqual([['4', true], ['1', false]]);
    expect(r[0].lines).toEqual(['tram:86']);
  });
});
