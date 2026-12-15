import { describe, it, expect } from 'vitest';
import { dzFeed } from '../scripts/lib/dz-feed.mjs';

describe('dzFeed', () => {
  const data = { updated: '2026-12-16T00:00:00Z', items: [{ id: 'm-1', lines: ['train:Frankston', 'tram:86'], kind: 'bus', title: 'Buses replace trains <Moorabbin & Frankston>', desc: 'Each night', start: '2026-12-14T09:45:00Z' }] };
  it('escapes text and links each item to its card', () => {
    const s = dzFeed(data, { site: 'https://e.x' });
    expect(s).toContain('<title>Buses replace trains: Frankston, Route 86</title>');
    expect(s).toContain('<link>https://e.x/disruptions/#d-m-1</link>');
    expect(s).toContain('&lt;Moorabbin &amp; Frankston&gt;');
    expect(s).not.toContain('<Moorabbin');
  });
  it('has a Chinese feed', () => {
    const s = dzFeed(data, { lang: 'zh', site: 'https://e.x' });
    expect(s).toContain('<title>巴士代替火车: Frankston, 86 路</title>');
    expect(s).toContain('https://e.x/zh/disruptions/');
  });
});
