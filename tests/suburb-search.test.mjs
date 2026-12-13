import { describe, it, expect } from 'vitest';
import { searchSuburbs, editDistance, splitPrediction } from '../public/lib/suburb-search.js';

const rows = [['vic/box-hill', 'Box Hill', '3128', 5], ['vic/box-hill-north', 'Box Hill North', '3129', 2], ['vic/box-hill-south', 'Box Hill South', '3128', 4],
  ['vic/glen-waverley', 'Glen Waverley', '3150', 3], ['vic/ascot-ballarat', 'Ascot (Ballarat)', '3364', null], ['vic/ascot-vale', 'Ascot Vale', '3032', 4],
  ['vic/mount-waverley', 'Mount Waverley', '3149', 2], ['vic/st-kilda', 'St Kilda', '3182', 5]];
const names = (q, n) => searchSuburbs(rows, q, n).map((x) => x.name);

describe('suburb search', () => {
  it('matches the start of the name first, shortest first', () => {
    expect(names('box')).toEqual(['Box Hill', 'Box Hill North', 'Box Hill South']);
  });
  it('matches a later word, and ignores spacing and case', () => {
    expect(names('waverley')).toEqual(['Glen Waverley', 'Mount Waverley']);
    expect(names('BOXHILL')[0]).toBe('Box Hill');
  });
  it('finds every suburb sharing a postcode', () => {
    expect(searchSuburbs(rows, '3128').map((x) => [x.name, x.kind])).toEqual([['Box Hill', 'postcode'], ['Box Hill South', 'postcode']]);
  });
  it('forgives small typos', () => {
    expect(names('Glen Waverly')).toContain('Glen Waverley');
    expect(names('St Klida')).toContain('St Kilda');
    expect(searchSuburbs(rows, 'Glen Waverly')[0].kind).toBe('typo');
  });
  it('finds split towns by either part of the name', () => {
    expect(names('ascot')).toEqual(['Ascot Vale', 'Ascot (Ballarat)']);
    expect(names('ballarat')).toContain('Ascot (Ballarat)');
  });
  it('returns nothing for empty or junk input, and caps the list', () => {
    expect(names('   ')).toEqual([]);
    expect(names('<img src=x>')).toEqual([]);
    expect(names('b', 2)).toHaveLength(2);
  });
  it('measures edits with swapped letters as one', () => {
    expect(editDistance('kilda', 'klida')).toBe(1);
    expect(editDistance('abc', 'xyz', 1)).toBe(2);
  });
  it('splits a name into typed part and prediction', () => {
    expect(splitPrediction('Box Hill', 'box')).toEqual(['Box', ' Hill']);
    expect(splitPrediction('Glen Waverley', 'waverly')).toEqual(['', 'Glen Waverley']);
  });
});
