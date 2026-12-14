import { describe, it, expect } from 'vitest';
import { pickPhotos } from '../scripts/lib/photos.mjs';

const pg = (title, w, lic, h = 1000) => ({ title: `File:${title}.jpg`, imageinfo: [{ width: w, height: h, thumburl: `t/${title}`, descriptionurl: `p/${title}`, extmetadata: { LicenseShortName: { value: lic }, Artist: { value: '<a href="x">Ann</a>' } } }] });

describe('pickPhotos', () => {
  it('keeps open, wide, landscape photos of places and drops vehicles, food and COVID signs', () => {
    const r = pickPhotos([pg('Kinetic 907 Box Hill', 4000, 'CC BY-SA 4.0'), pg('Dumplings in Box Hill', 4000, 'CC BY 2.0'), pg('COVID-19 check-in code', 3000, 'CC BY 4.0'),
      pg('Town hall', 1000, 'CC0'), pg('Shop', 3000, 'All rights reserved'), pg('Main Street looking west', 6896, 'CC BY 2.0'), pg('Box Hill Town Hall 2026 2', 3818, 'CC BY 4.0'), pg('Box Hill Town Hall 2026 3', 3818, 'CC BY 4.0')]);
    expect(r.hero.title).toBe('Main Street looking west');
    expect(r.hero.author).toBe('Ann');
    expect(r.gallery.map((x) => x.title)).toEqual(['Box Hill Town Hall 2026 2']);
  });
  it('returns null when nothing qualifies', () => {
    expect(pickPhotos([pg('Ventura bus', 4000, 'CC BY 2.0')])).toBeNull();
  });
});

import { pickPhotos as pick2 } from '../scripts/lib/photos.mjs';
it('skips celebrations and screens', () => {
  const mk = (t) => ({ title: `File:${t}.jpg`, imageinfo: [{ width: 2000, height: 1200, thumburl: 'x', descriptionurl: 'y', extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' }, Artist: { value: 'a' } } }] });
  const r = pick2([mk('Chinese New Year celebration Box Hill'), mk('CRT monitors in a shop')]);
  expect(r).toBe(null);
});
import { refilter } from '../scripts/lib/photos.mjs';
it('refilter drops cached picks the rule now skips and promotes the next', () => {
  const p = (title) => ({ title });
  expect(refilter({ hero: p('Chinese New Year celebration Box Hill'), gallery: [p('Box Hill Town Hall'), p('CRT monitors')] }))
    .toEqual({ hero: p('Box Hill Town Hall'), gallery: [] });
  expect(refilter(null)).toBe(null);
});
it('refilter drops camera-numbered titles unless they name a place, and roadworks', () => {
  const p = (title) => ({ title });
  expect(refilter({ hero: p('Pimelea axiflora Otway Ranges IMG 4630'), gallery: [p('Lorne pier IMG 1234'), p('Tram track replacement works Plenty Road')] }))
    .toEqual({ hero: p('Lorne pier IMG 1234'), gallery: [] });
});
it('refilter drops species shots titled by their Latin name', () => {
  const p = (title) => ({ title });
  expect(refilter({ hero: p('Poropterus simsoni'), gallery: [p('Lorne Beach')] })).toEqual({ hero: p('Lorne Beach'), gallery: [] });
  expect(refilter({ hero: p('Box Hill town hall'), gallery: [] }).hero.title).toBe('Box Hill town hall');
});
it('skips Flickr imports unless the title names a place, and festas', () => {
  const p = (title) => ({ title });
  expect(refilter({ hero: p('Pako Festa 2022 (51906071418)'), gallery: [p('Store Dummy, Australia (6216522647)'), p('The Hills of Korumburra (16280952611)'), p('Pakenham Station March 2024 3')] }))
    .toEqual({ hero: p('The Hills of Korumburra (16280952611)'), gallery: [p('Pakenham Station March 2024 3')] });
});
