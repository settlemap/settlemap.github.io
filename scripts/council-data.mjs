// Reads what the council pages need: every suburb record (through the suburb kit) and the council-level files.
// Shared by build.mjs and the local server so both draw the same pages.
import { readFileSync } from 'node:fs';
import { councils } from './lib/council.mjs';
import { councilKey } from '../public/lib/council-key.js';

export function loadCouncils(root, kit) {
  const json = (f) => { try { return JSON.parse(readFileSync(new URL(`data/${f}`, root), 'utf8')); } catch { return null; } };
  const pokies = json('pokies-vic.json'), casey = json('bins-casey.json');
  const list = councils(kit.index.map(([id]) => kit.record(id)), { pokies, liquor: json('liquor-vic.json'), psr: json('psr-vic.json') });
  // Bin days, where a council publishes them as open data.
  for (const c of list) {
    if (c.slug === 'casey' && casey?.suburbs) c.bins = { kind: 'zones', suburbs: casey.suburbs };
    if (c.slug === 'ballarat') c.bins = { kind: 'lookup' };
  }
  const rents = json('rents-lga-vic.json'), waste = json('waste-vic.json'), places = json('places-council.json'), news = json('news-council.json');
  for (const c of list) {
    const k = councilKey(c.name);
    if (rents?.councils?.[k]) c.rent = { ...rents.councils[k], period: rents.period, state: rents.state };
    if (rents?.affordable?.councils?.[k]) c.aff = { v: rents.affordable.councils[k], all: rents.affordable };
    if (waste?.councils?.[k]) c.waste = { ...waste.councils[k], fy: waste.fy, back: waste.back, state: waste.state };
    if (places?.[c.slug]) c.places = places[c.slug];
    if (news?.councils?.[c.slug]?.items?.length) c.news = news.councils[c.slug];
  }
  return { pokies, list };
}
