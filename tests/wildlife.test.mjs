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
    expect(ix[0]).toEqual(['vic/x', 'X', -37, 145, 2, 5, [['Ant', 'Ant'], ['Bird', '鸟']], { birds: 4, insects: 50 }]);
  });
});
