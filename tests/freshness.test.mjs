import { describe, it, expect } from 'vitest';
import { problems } from '../scripts/lib/freshness.mjs';

describe('data health', () => {
  const now = Date.parse('2026-12-15T10:00:00Z'), L = { 'a.json': 3600e3, 'b.json': 0, 'c.json': 3600e3 };
  it('flags stale, missing and undated files, worst first', () => {
    const p = problems({ 'a.json': { updated: '2026-12-15T05:00:00Z' }, 'b.json': { error: 'HTTP 404' }, 'c.json': {} }, now, L);
    expect(p.map((x) => x.file)).toEqual(['b.json', 'c.json', 'a.json']);
    expect(p[2].why).toMatch(/5 h ago/);
  });
  it('is quiet when everything is fresh', () => {
    expect(problems({ 'a.json': { updated: '2026-12-15T09:30:00Z' }, 'b.json': {}, 'c.json': { updated: '2026-12-15T09:59:00Z' } }, now, L)).toEqual([]);
  });
});
