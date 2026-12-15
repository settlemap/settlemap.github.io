import { describe, it, expect } from 'vitest';
import { liveNear, ago } from '../public/lib/live-near.js';

const at = [-37.82, 145.12];
const feeds = {
  news: { live: [{ title: 'Grass fire, Box Hill', kind: 'Grass Fire', level: 'advice', at: [-37.821, 145.121], date: '2026-12-15T01:00:00Z', link: 'x' }, { title: 'Far fire', at: [-36, 144], date: '2026-12-15T02:00:00Z' }],
    items: [{ title: 'Police appeal', source: 'Victoria Police', at: [-37.83, 145.12], date: '2026-12-14T01:00:00Z' }] },
  roads: { items: [{ title: 'Whitehorse Rd', kind: 'Roadworks', status: 'Lane closed', at: [-37.819, 145.13], date: '2026-12-15T00:30:00Z' },
    { title: 'Old closure', at: [-37.82, 145.12], date: '2026-12-01T00:00:00Z', until: '2026-12-02T00:00:00Z' }] },
  incidents: { items: [{ title: 'No place', at: null }, { title: 'Police appeal', at: [-37.83, 145.12], date: '2026-12-14T01:00:00Z' }] },
};

describe('liveNear', () => {
  it('keeps items within range, newest first, without ended roadworks or repeats', () => {
    const r = liveNear(feeds, at, { now: Date.parse('2026-12-15T03:00:00Z') });
    expect(r.map((x) => x.title)).toEqual(['Grass fire, Box Hill', 'Whitehorse Rd', 'Police appeal']);
    expect(r[0]).toMatchObject({ kind: 'warn', sub: 'Grass Fire · advice', link: 'x' });
    expect(r[1].km).toBeCloseTo(0.9, 1);
  });
  it('says how long ago', () => {
    const w = { min: '{n} min ago', h: '{n} h ago', d: '{n} days ago' }, now = Date.parse('2026-12-15T03:00:00Z');
    expect(ago('2026-12-15T02:48:00Z', now, w)).toBe('12 min ago');
    expect(ago('2026-12-15T00:00:00Z', now, w)).toBe('3 h ago');
    expect(ago('2026-12-12T03:00:00Z', now, w)).toBe('3 days ago');
  });
});

describe('liveNear staleness', () => {
  const now = Date.parse('2026-12-15T10:00:00Z'), at = [-37.8, 144.9];
  const old = '2026-08-18T10:00:00Z', recent = '2026-12-14T10:00:00Z';
  it('drops old crashes and news but keeps works with a future end', () => {
    const out = liveNear({
      roads: { items: [{ at, title: 'Old crash', since: old }, { at, title: 'Works', since: old, until: '2027-01-01T00:00:00Z' }, { at, title: 'New crash', since: recent }] },
      news: { items: [{ at, title: 'Old news', date: old }], live: [{ at, title: 'Warn', date: old }] },
    }, at, { now });
    expect(out.map((x) => x.title).sort()).toEqual(['New crash', 'Warn', 'Works']);
  });
});

describe('liveNear ranks warnings by level', () => {
  it('emergency, then watch and act, then advice, then the rest by date', () => {
    const at = [-37.8, 144.9], now = Date.parse('2026-12-16T10:00:00Z'), d = (h) => new Date(now - h * 36e5).toISOString();
    const out = liveNear({
      news: { live: [{ at, title: 'A', level: 'advice', date: d(0) }, { at, title: 'E', level: 'emergency', date: d(5) }, { at, title: 'W', level: 'watch', date: d(2) }] },
      roads: { items: [{ at, title: 'R', since: d(0) }] },
    }, at, { now });
    expect(out.map((x) => x.title)).toEqual(['E', 'W', 'A', 'R']);
    expect(out[0].level).toBe('emergency');
  });
});
