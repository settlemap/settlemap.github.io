import { describe, it, expect } from 'vitest';
import { groupOf, splitWildlife } from '../scripts/lib/wildlife.mjs';

describe('groupOf', () => {
  it('names the everyday groups', () => {
    expect(groupOf({ class: 'Aves', phylum: 'Chordata' })).toBe('birds');
    expect(groupOf({ class: 'Squamata', phylum: 'Chordata' })).toBe('reptiles');
    expect(groupOf({ phylum: 'Chordata' })).toBe('fish'); // fish GBIF files with no class
    expect(groupOf({ class: 'Ascidiacea', phylum: 'Chordata' })).toBe('sea');
    expect(groupOf({ class: 'Malacostraca', phylum: 'Arthropoda' })).toBe('sea');
    expect(groupOf({ class: 'Insecta', phylum: 'Arthropoda' })).toBe('insects');
    expect(groupOf({ class: 'Clitellata', phylum: 'Annelida' })).toBe('other');
  });
});

describe('splitWildlife', () => {
  it('fills names, orders by group then records, and skips empty suburbs', () => {
    const all = { updated: 'u', years: 'y', radiusKm: 3,
      species: { 1: ['A a', 'Ant', '', 'insects'], 2: ['B b', 'Bird', '鸟', 'birds'], 3: ['C c', 'Crow', '', 'birds'] },
      suburbs: { 'vic/x': { n: 9, m: [1], v: [[2, 4], [3, 7]], o: [[1, 50], [99, 1]] }, 'vic/y': { n: 0, m: [], v: [], o: [] } } };
    const out = splitWildlife(all);
    expect(Object.keys(out)).toEqual(['vic/x']);
    expect(out['vic/x'].a.map((r) => r[1])).toEqual(['Crow', 'Bird', 'Ant']);
    expect(out['vic/x'].a[1]).toEqual(['B b', 'Bird', '鸟', 'birds', 4, 2]);
  });
});

import { wildlifeIndex } from '../scripts/lib/wildlife.mjs';
describe('wildlifeIndex', () => {
  it('ranks suburbs by kinds listed and names their busiest animals', () => {
    const all = { species: { 1: ['A a', 'Ant', '', 'insects'], 2: ['B b', 'Bird', '鸟', 'birds'] },
      suburbs: { 'vic/x': { name: 'X', c: [-37, 145], n: 5, m: [], v: [[2, 4]], o: [[1, 50]] }, 'vic/y': { name: 'Y', c: [-38, 146], n: 2, m: [], v: [[2, 2]], o: [] }, 'vic/z': { name: 'Z', n: 1, m: [], v: [[2, 1]], o: [] } } };
    const ix = wildlifeIndex(all);
    expect(ix.map((r) => r[0])).toEqual(['vic/x', 'vic/y']);
    expect(ix[0]).toEqual(['vic/x', 'X', -37, 145, 2, 5, [['Ant', 'Ant'], ['Bird', '鸟']], { birds: 4, insects: 50 }, [], { birds: 1, insects: 1 }]);
  });
});

import { speciesIndex } from '../scripts/lib/wildlife.mjs';
describe('speciesIndex', () => {
  const all = { species: { 1: ['A a', 'Ant', '蚂蚁', 'insects'], 2: ['B b', 'Bee', 'B b', 'insects'] },
    suburbs: { 'vic/x': { v: [], o: [[1, 5], [2, 1]] }, 'vic/y': { v: [[1, 9]], o: [] }, 'vic/z': { v: [[3, 4]], o: [] } } };
  it('uses statewide months when present and lists top suburbs', () => {
    const rows = speciesIndex(all, { 1: [40, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]] });
    expect(rows[0]).toEqual([1, 'A a', 'Ant', '蚂蚁', 'insects', 40, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], [['vic/y', 9], ['vic/x', 5]]]);
  });
  it('falls back to suburb records, drops zh equal to sci, ignores unknown species', () => {
    const rows = speciesIndex(all);
    expect(rows.find((r) => r[0] === 2)).toEqual([2, 'B b', 'Bee', '', 'insects', 1, 0, [['vic/x', 1]]]);
    expect(rows.length).toBe(2);
  });
});

describe('speciesIndex spread', () => {
  it('skips a top suburb whose centre is next to one already listed', () => {
    const all = { species: { 1: ['A a', 'Ant', '', 'insects'] }, suburbs: {
      'vic/a': { c: [-37.8, 145.0], v: [[1, 9]], o: [] }, 'vic/b': { c: [-37.81, 145.01], v: [[1, 8]], o: [] }, 'vic/c': { c: [-38.2, 145.5], v: [[1, 2]], o: [] } } };
    expect(speciesIndex(all)[0][7]).toEqual([['vic/a', 9], ['vic/c', 2]]);
  });
});

import { vicCoast, coastKm, dropInlandMarine } from '../scripts/lib/wildlife.mjs';
describe('inland marine records', () => {
  const states = { features: [{ properties: { st: 'VIC' }, geometry: { type: 'Polygon', coordinates: [[[145, -38.5], [146, -38.6], [146, -36.0], [145, -36.0], [145, -38.5]]] } }] };
  const coast = vicCoast(states);
  it('keeps only the southern outline as coast', () => {
    expect(coast).toEqual([[-38.5, 145], [-38.6, 146], [-38.5, 145]]);
    expect(Math.round(coastKm([-37.5, 145], coast))).toBe(111);
  });
  it('drops sea-only species from inland suburbs and their statewide months', () => {
    const all = { species: { 1: ['S', 'Snail', '', 'sea'], 2: ['B', 'Bird', '', 'birds'] }, suburbs: {
      'vic/coast': { c: [-38.49, 145.01], v: [[1, 5], [2, 3]], o: [] }, 'vic/hills': { c: [-37.5, 145.5], v: [[1, 900], [2, 4]], o: [] } } };
    const { all: a, months: m } = dropInlandMarine(all, { 1: [900, []], 2: [7, []] }, [1], coast);
    expect(a.suburbs['vic/coast'].v).toEqual([[1, 5], [2, 3]]);
    expect(a.suburbs['vic/hills'].v).toEqual([[2, 4]]);
    expect(m).toEqual({ 2: [7, []] });
  });
});

import { okLicence, plainText } from '../scripts/lib/wildlife.mjs';
describe('photo licences', () => {
  it('takes PD, CC0, CC BY, CC BY-SA and refuses NC or ND', () => {
    for (const ok of ['CC BY-SA 4.0', 'CC BY 2.0', 'CC0', 'Public domain', 'cc-by-sa-3.0']) expect(okLicence(ok)).toBe(true);
    for (const no of ['CC BY-NC 4.0', 'CC BY-NC-SA 2.0', 'CC BY-ND 4.0', '', 'GFDL', 'All rights reserved']) expect(okLicence(no)).toBe(false);
  });
  it('strips HTML from author fields', () => {
    expect(plainText('<a href="x">Jane&nbsp;Doe</a> &amp; Co')).toBe('Jane Doe & Co');
  });
});
