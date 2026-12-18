import { describe, it, expect } from 'vitest';
import { nearRoutes } from '../public/lib/me-routes.js';

const all = [
  ['A', -37.68312, 145.01325, 0, ['555|Epping - Northland']],
  ['B', -37.68262, 145.01268, 0.1, ['557|Thomastown loop']],
  ['C', -37.68258, 145.01138, 0.2, ['357|Wollert West - Thomastown', '554|Thomastown loop']],
  ['D', -37.68522, 145.01311, 0.2, ['555|Epping - Northland']],
  ['Far', -37.75, 145.1, 9, ['999|Far away']],
];

describe('nearRoutes', () => {
  it('lists every distinct route near the home, nearest first', () => {
    expect(nearRoutes(all, [-37.6831, 145.0132]).map((x) => x.id)).toEqual(['555', '557', '357', '554']);
  });
  it('stops at n', () => expect(nearRoutes(all, [-37.6831, 145.0132], { n: 2 }).map((x) => x.id)).toEqual(['555', '557']));
  it('falls back to the nearest stop when none is close', () => {
    expect(nearRoutes(all, [-37.76, 145.11]).map((x) => x.id)).toEqual(['999']);
  });
  it('handles no stops', () => expect(nearRoutes([], [-37, 145])).toEqual([]));
});
