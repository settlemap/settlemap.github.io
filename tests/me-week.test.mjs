import { describe, it, expect } from 'vitest';
import { markNew, weekWeather, airDays, weekend } from '../public/lib/me-week.js';

describe('markNew', () => {
  it('marks only items after the last visit', () => {
    const r = markNew([{ date: '2026-12-10T00:00:00Z' }, { date: '2026-12-14T00:00:00Z' }], Date.parse('2026-12-12T00:00:00Z'));
    expect(r.map((x) => x.isNew)).toEqual([false, true]);
  });
  it('marks nothing on a first visit or without a date', () => {
    expect(markNew([{ date: '2026-12-14T00:00:00Z' }], 0)[0].isNew).toBe(false);
    expect(markNew([{}], 1)[0].isNew).toBe(false);
  });
});

describe('weekWeather', () => {
  it('rounds the days and picks out hot, wet and high-UV days', () => {
    const w = weekWeather({ time: ['2026-12-15', '2026-12-16'], temperature_2m_max: [36.4, 22.1], temperature_2m_min: [18.2, 12.6], precipitation_probability_max: [10, 80], uv_index_max: [11.2, 4] });
    expect(w.days[0]).toEqual({ date: '2026-12-15', max: 36, min: 18, rain: 10, uv: 11, gust: 0, mm: 0 });
    expect(w.hot.length).toBe(1); expect(w.wet[0].date).toBe('2026-12-16'); expect(w.uv.length).toBe(1);
  });
  it('copes with no data', () => { expect(weekWeather(null).days).toEqual([]); });
});

describe('airDays', () => {
  it('averages each day and flags days over the 25 µg/m³ standard', () => {
    const a = airDays({ time: ['2026-12-15T00:00', '2026-12-15T01:00', '2026-12-16T00:00'], pm2_5: [10, 20, 40] });
    expect(a.days).toEqual([{ date: '2026-12-15', pm: 15 }, { date: '2026-12-16', pm: 40 }]);
    expect(a.bad.map((x) => x.date)).toEqual(['2026-12-16']);
  });
});

describe('weekend', () => {
  it('gives the coming weekend, or this one on a Saturday or Sunday', () => {
    expect(weekend(new Date(2026, 11, 15))).toEqual(['2026-12-19', '2026-12-20']);
    expect(weekend(new Date(2026, 11, 19))).toEqual(['2026-12-19', '2026-12-20']);
    expect(weekend(new Date(2026, 11, 20))).toEqual(['2026-12-19', '2026-12-20']);
  });
});

describe('weekWeather heads-ups', () => {
  it('flags strong gusts and heavy rain', () => {
    const w = weekWeather({ time: ['2026-12-15', '2026-12-16'], temperature_2m_max: [20, 20], temperature_2m_min: [10, 10], precipitation_probability_max: [90, 0], uv_index_max: [3, 3], wind_gusts_10m_max: [72, 40], precipitation_sum: [31.2, 0] });
    expect(w.windy.map((x) => x.date)).toEqual(['2026-12-15']);
    expect(w.heavy.map((x) => x.mm)).toEqual([31]);
  });
});
