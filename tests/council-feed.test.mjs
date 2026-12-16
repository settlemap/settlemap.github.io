import { describe, it, expect } from 'vitest';
import { councilFeed } from '../scripts/lib/council-feed.mjs';

describe('councilFeed', () => {
  const c = { name: 'Darebin City', slug: 'darebin', lines: ['train:Hurstbridge', 'tram:86'], news: { items: [{ title: 'Pool & park', link: 'https://council.example/a', date: '2026-12-16T00:00:00Z' }] } };
  const dz = { updated: '2026-12-16T01:00:00Z', items: [
    { id: 'a', kind: 'bus', lines: ['train:Hurstbridge', 'train:Mernda'], title: 'Buses replace trains', start: '2026-12-15T00:00:00Z' },
    { id: 'b', kind: 'bus', lines: ['train:Frankston'], title: 'Elsewhere', start: '2026-12-17T00:00:00Z' }] };
  const xml = councilFeed(c, dz, { site: 'https://x.test' });
  it('keeps notices on the council\'s lines and its news, newest first', () => {
    const titles = [...xml.matchAll(/<item>\s*<title>([^<]*)<\/title>/g)].map((m) => m[1]);
    expect(titles).toEqual(['Pool &amp; park', expect.stringContaining('Hurstbridge')]);
    expect(xml).not.toContain('Elsewhere');
    expect(xml).not.toContain('Mernda');
  });
  it('links notices to the disruptions page', () => expect(xml).toContain('https://x.test/disruptions/#d-a'));
});
