import { describe, it, expect } from 'vitest';
import { S, t } from '../public/suburb/i18n.js';
import { summary, pills, facts, ssr, crimeView, rankIndex, hm, photoCredit, period, unshout } from '../public/suburb/render.js';

const sources = { 'csa-vic': { name: 'Crime Statistics Agency Victoria' } };
const rec = (crime, extra = {}) => ({
  id: 'vic/test', name: 'Testville', postcode: '3000', pop: { value: 5000 }, flags: {},
  answers: { crime, crashes: { status: 'ok', fatal: 1, serious: 2, years: '2022–2026', byYear: [{ year: 2025, fatal: 1, serious: 1 }, { year: 2026, fatal: 0, serious: 1 }] },
    bushfire: { status: 'out' }, flood: { status: 'out', overlays: [] }, planning: { items: [{ key: 'MAEO', status: 'out' }] } },
  renting: { median: 500, change: 0.03 }, ...extra,
});
const crime = (band, percentile, rate = 50) => ({ status: 'ok', band, percentile, rate, stateMedian: 42.9, total: 100, prev: 90, periodEnd: '2026-06', trend: [1, 2], trendYears: ['2025', '2026'], source: 'csa-vic' });

describe('suburb i18n', () => {
  const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? flat(v, `${p}${k}.`) : [[p + k, v]]));
  const en = Object.fromEntries(flat(S.en)), zh = Object.fromEntries(flat(S['zh-Hans']));
  it('has the same keys in both languages', () => expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort()));
  it('uses the same placeholders in both languages', () => {
    const ph = (s) => (typeof s === 'string' ? (s.match(/\{\w+\}/g) || []).sort() : []);
    for (const k of Object.keys(en)) expect(ph(zh[k]), k).toEqual(ph(en[k]));
  });
  it('fills placeholders and falls back to English', () => {
    expect(t('zh-Hans', 'residents', { n: '9' })).toContain('9');
    expect(t('xx', 'shareBtn')).toBe('Share');
  });
});

describe('crimeView', () => {
  it('reads bands 4–5 as high, 3 as typical and 1–2 as low', () => {
    expect(crimeView(rec(crime(5, 92))).kind).toBe('high');
    expect(crimeView(rec(crime(3, 50))).kind).toBe('typical');
    const low = crimeView(rec(crime(1, 4)));
    expect(low.kind).toBe('low');
    expect(low.p).toBe(96); // low suburbs quote the share above them
  });
  it('treats missing data as none', () => {
    expect(crimeView(rec({ status: 'nodata' })).kind).toBe('none');
    expect(crimeView(rec(undefined)).kind).toBe('none');
  });
});

describe('summary', () => {
  it('is dated and sourced for a high-crime suburb', () => {
    const s = summary(rec(crime(5, 92, 127.4)), 'en', sources);
    expect(s).toContain('June 2026');
    expect(s).toContain('127.4');
    expect(s).toContain('92%');
    expect(s).toContain('Crime Statistics Agency Victoria');
  });
  it('quotes the state median for a typical suburb', () => expect(summary(rec(crime(3, 50)), 'en', sources)).toContain('42.9'));
  it('names no source when there is no crime rate', () => {
    const s = summary(rec({ status: 'nodata' }), 'zh-Hans', sources);
    expect(s).not.toContain('Crime Statistics Agency');
    expect(s).not.toMatch(/\{\w+\}/);
  });
  it('mentions bushfire and flood when the centre is in them', () => {
    const r = rec(crime(3, 50)); r.answers.bushfire.status = 'in'; r.answers.flood.status = 'in';
    expect(summary(r, 'en', sources)).toMatch(/bushfire/i);
    expect(summary(r, 'en', sources)).toMatch(/flood/i);
  });
});

describe('pills', () => {
  it('puts crime first and rent second', () => {
    const p = pills(rec(crime(5, 92)), 'en');
    expect(p[0].html).toContain('92%');
    expect(p[1].html).toContain('$500');
    expect(p[1].html).toContain('+3%');
  });
  it('drops the rent pill when there is no rent', () => {
    expect(pills(rec(crime(5, 92), { renting: null }), 'en').some((p) => p.html.includes('Rent'))).toBe(false);
  });
  it('uses the singular for one planning flag', () => {
    const r = rec(crime(3, 50)); r.answers.planning.items[0].status = 'in';
    expect(pills(r, 'en').at(-1).html).toContain('1</b> other planning flag');
    expect(pills(r, 'en').at(-1).html).not.toContain('flags');
  });
});

describe('ssr', () => {
  it('escapes the name and leaves no placeholder behind', () => {
    const html = ssr(rec(crime(5, 92), { name: 'A <b>&</b> B' }), 'en', sources);
    expect(html).toContain('A &lt;b&gt;&amp;&lt;/b&gt; B');
    expect(html).not.toMatch(/\{\w+\}|undefined|NaN/);
  });
  it('shows the no-photo hero without a credit', () => {
    const html = ssr(rec(crime(5, 92)), 'en', sources);
    expect(html).toContain('no-photo');
    expect(html).not.toContain('class="credit"');
  });
  it('credits a photo with author and licence links', () => {
    const ph = { thumb: 'https://x/y.jpg', title: 'Town hall', author: 'Jo', licence: 'CC BY-SA 4.0', licenceUrl: 'https://cc/', page: 'https://commons/f' };
    const html = ssr(rec(crime(5, 92), { photos: { hero: ph } }), 'zh-Hans', sources);
    expect(html).toContain('https://x/y.jpg');
    expect(html).toContain('href="https://cc/"');
    expect(photoCredit(ph, 'en')).toContain('>Jo</a>');
  });
  it('draws crash bars per year and labels the last as partial', () => {
    const html = ssr(rec(crime(5, 92)), 'en', sources);
    expect(html).toContain('2026 so far');
  });
  it('hides the median KPI when the median is missing', () => {
    const c = crime(5, 92); c.stateMedian = null;
    expect(ssr(rec(c), 'en', sources)).not.toContain('Infinity');
  });
});

describe('helpers', () => {
  it('rankIndex finds the first rate at or above', () => {
    const rates = [[1, 1], [2, 1], [5, 3], [9, 5]];
    expect(rankIndex(rates, 0)).toBe(0);
    expect(rankIndex(rates, 5)).toBe(2);
    expect(rankIndex(rates, 10)).toBe(4);
  });
  it('formats minutes and periods', () => {
    expect(hm(314, 'en')).toMatch(/5.*14/);
    expect(period('2026-06', 'en')).toBe('June 2026');
    expect(period('2026-06', 'zh-Hans')).toBe('2026 年 6 月');
  });
});

describe('facts', () => {
  it('gives label, value and note rows in both languages', () => {
    const r = { name: 'X', answers: { crime: { status: 'ok', rate: 21.3, band: 1, percentile: 16 } } };
    const en = facts(r, 'en'), zh = facts(r, 'zh-Hans');
    expect(en[0]).toMatchObject({ label: 'Crime', value: 'Lower than 84% of suburbs', sub: '21.3 per 1,000 residents a year' });
    expect(zh[0].value).toBe('低于 84% 的区');
    expect(en.every((f) => !/[{}]|undefined/.test(f.value + f.sub))).toBe(true);
  });
});

describe('unshout', () => {
  it('puts names filed in capitals in title case and leaves others alone', () => {
    expect(unshout('METROPOLITAN 50 - CAMPBELLFIELD - BARRY RD')).toBe('Metropolitan 50 – Campbellfield – Barry Rd');
    expect(unshout('Black Saturday')).toBe('Black Saturday');
    expect(unshout('')).toBe('');
  });
});
