import { describe, it, expect } from 'vitest';
import { daysFrom, trainHoursByDay, airOverByDay } from '../scripts/lib/records.mjs';

describe('records', () => {
  const now = Date.parse('2026-12-17T02:00:00Z'); // 1 pm on 17 Dec in Melbourne
  it('lists Melbourne days from the start', () => expect(daysFrom('2026-12-15T21:53:00Z', now)).toEqual(['2026-12-16', '2026-12-17']));
  it('adds up hours without trains over lines, per day', () => {
    // 10 am to 1 pm Melbourne on 16 Dec (UTC+11), on two lines.
    const hist = { since: '2026-12-15T21:00:00Z', items: { a: { l: ['train:Belgrave', 'train:Lilydale'], k: 'bus', s: '2026-12-15T23:00:00Z', e: '2026-12-16T02:00:00Z' }, b: { l: ['train:Belgrave'], k: 'delay', s: '2026-12-15T23:00:00Z', e: '2026-12-16T02:00:00Z' }, c: { l: ['tram:96'], k: 'stop', s: '2026-12-15T23:00:00Z', e: '2026-12-16T02:00:00Z' } } };
    expect(trainHoursByDay(hist, { now })).toEqual([{ d: '2026-12-16', v: 6 }, { d: '2026-12-17', v: 0 }]);
  });
  it('counts air sites over the standard', () => {
    expect(airOverByDay({ days: { '2026-12-17': { a: [30, 10] }, '2026-12-16': { a: [1.7, 10], b: [26, 12], c: [null, 3] } } }))
      .toEqual([{ d: '2026-12-16', v: 1, n: 2 }, { d: '2026-12-17', v: 1, n: 1 }]);
  });
});

describe('records page', async () => {
  const { recordsPage } = await import('../scripts/records-page.mjs');
  const days = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`2026-12-${String(10 + i).padStart(2, '0')}`, { a: [i * 4, 10] }]));
  it('draws a chart once a record holds a week, and waits before that', () => {
    const html = recordsPage('en', { data: { air: { since: '2026-12-10T00:00:00Z', days } }, now: Date.parse('2026-12-20T01:00:00Z') });
    expect(html).toContain('<svg');
    expect((html.match(/<rect /g) || []).length).toBe(10);
    const early = recordsPage('en', { data: { air: { since: '2026-12-18T00:00:00Z', days: { '2026-12-18': { a: [3, 10] } } } }, now: Date.parse('2026-12-20T01:00:00Z') });
    expect(early).not.toContain('<svg');
    expect(early).toContain('once the record holds 7 days');
  });
});
