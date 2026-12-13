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
