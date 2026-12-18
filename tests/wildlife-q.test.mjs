import { describe, it, expect } from 'vitest';
import { monthUrl, monthsFrom, peakMonths, nameMatch } from '../public/lib/wildlife-q.js';

describe('wildlife-q', () => {
  it('builds the GBIF month question with the same filters as the build', () => {
    const u = new URL(monthUrl({ taxonKey: 123, lat: -37.8, lon: 145.1, km: 3, datasets: ['a', 'b'] }));
    expect(u.searchParams.getAll('datasetKey')).toEqual(['a', 'b']);
    expect(u.searchParams.getAll('license')).toEqual(['CC0_1_0', 'CC_BY_4_0']);
    expect(u.searchParams.get('year')).toBe('2021,2026');
    expect(u.searchParams.get('geoDistance')).toBe('-37.8,145.1,3km');
    expect(u.searchParams.get('taxonKey')).toBe('123');
    expect(u.searchParams.get('limit')).toBe('0');
    expect(u.searchParams.get('facet')).toBe('month');
  });
  it('reads months, filling gaps with 0', () => {
    const m = monthsFrom({ facets: [{ field: 'MONTH', counts: [{ name: '9', count: 3 }, { name: '1', count: 2 }] }] });
    expect(m).toEqual([2, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0]);
    expect(monthsFrom(null)).toEqual(Array(12).fill(0));
  });
  it('finds the busiest months, ties by calendar order', () => {
    expect(peakMonths([2, 0, 5, 5, 0, 0, 0, 0, 0, 0, 0, 1])).toEqual([2, 3, 0]);
    expect(peakMonths(Array(12).fill(0))).toEqual([]);
  });
  it('matches any name, ignoring case and accents', () => {
    expect(nameMatch(['Rainbow Lorikeet', '彩虹吸蜜鹦鹉', 'Trichoglossus moluccanus'], 'lori')).toBe(true);
    expect(nameMatch(['Rainbow Lorikeet', '彩虹吸蜜鹦鹉'], '吸蜜')).toBe(true);
    expect(nameMatch(['Émeu'], 'emeu')).toBe(true);
    expect(nameMatch(['Magpie'], 'crow')).toBe(false);
    expect(nameMatch(['Magpie'], '  ')).toBe(true);
  });
});

import { mediaHtml } from '../public/lib/wildlife-q.js';
describe('mediaHtml', () => {
  const m = { img: 'https://upload.wikimedia.org/x.jpg', page: 'https://commons.wikimedia.org/wiki/File:X.jpg', lic: 'CC BY-SA 4.0', licUrl: 'https://creativecommons.org/licenses/by-sa/4.0', by: 'Jane <Doe>', en: 'A bird.', enT: 'Rainbow lorikeet', zh: '一种鸟。', zhT: '彩虹吸蜜鹦鹉' };
  it('credits photo author, licence and Commons, and the article with its licence', () => {
    const h = mediaHtml(m, { name: 'Lorikeet' });
    expect(h).toContain('Jane &lt;Doe&gt;');
    expect(h).toContain('href="https://creativecommons.org/licenses/by-sa/4.0"');
    expect(h).toContain('Wikimedia Commons');
    expect(h).toContain('https://en.wikipedia.org/wiki/Rainbow_lorikeet');
    expect(h).toContain('A bird.');
  });
  it('uses the Chinese article on Chinese pages, the English one when there is none', () => {
    expect(mediaHtml(m, { zh: true })).toContain('一种鸟。');
    expect(mediaHtml({ ...m, zh: '' }, { zh: true })).toContain('A bird.');
    expect(mediaHtml({}, {})).toBe('');
  });
});
