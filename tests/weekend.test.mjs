import { describe, it, expect } from 'vitest';
import { weekendDates, dayScore, weekendPicks } from '../public/lib/weekend.js';

describe('weekendDates', () => {
  it('a weekday plans for the coming Saturday and Sunday', () => {
    expect(weekendDates(new Date(2026, 11, 15))).toEqual(['2026-12-19', '2026-12-20']); // Tue
  });
  it('Friday is the next day', () => expect(weekendDates(new Date(2026, 11, 18))).toEqual(['2026-12-19', '2026-12-20']));
  it('Saturday counts this weekend', () => expect(weekendDates(new Date(2026, 11, 19))).toEqual(['2026-12-19', '2026-12-20']));
  it('Sunday only has today left', () => expect(weekendDates(new Date(2026, 11, 20))).toEqual(['2026-12-20']));
  it('crosses a month end', () => expect(weekendDates(new Date(2026, 11, 29))).toEqual(['2027-01-02', '2027-01-03']));
});

describe('dayScore', () => {
  it('mild and dry beats hot, cold and wet', () => {
    const ideal = dayScore({ hi: 23, rain: 0 });
    expect(ideal).toBe(100);
    expect(dayScore({ hi: 38, rain: 0 })).toBeLessThan(ideal);
    expect(dayScore({ hi: 23, rain: 90 })).toBeLessThan(dayScore({ hi: 30, rain: 10 }));
  });
  it('no forecast scores 0', () => expect(dayScore({ hi: null, rain: 0 })).toBe(0));
});

describe('weekendPicks', () => {
  const f = (hi, rain) => ({ time: ['2026-12-19', '2026-12-20'], temperature_2m_max: hi, precipitation_probability_max: rain, weather_code: [0, 0] });
  it('ranks by the two days together, best first, and drops places missing a day', () => {
    const places = ['wet', 'good', 'hot', 'gap'];
    const fc = [f([22, 22], [80, 90]), f([24, 22], [5, 10]), f([36, 37], [0, 0]), { time: ['2026-12-19'], temperature_2m_max: [22], precipitation_probability_max: [0] }];
    const r = weekendPicks(places, fc, ['2026-12-19', '2026-12-20'], 3);
    expect(r.map((x) => x.place)).toEqual(['good', 'hot', 'wet']);
    expect(r[0].days[0]).toMatchObject({ date: '2026-12-19', hi: 24, rain: 5 });
  });
});
