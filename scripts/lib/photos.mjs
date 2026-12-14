// Picks openly licensed Wikimedia Commons photos for a suburb page from a geosearch result.
// Streets, buildings and landscapes only: no people, vehicles, plates, logos, food or screens.

const LICENCE = /^(CC0|CC BY(-SA)? \d(\.\d)?( \w+)?|Public domain|PD\b)/i;
const SKIP = /\b(bus|buses|kinetic|ventura|skybus|tram\s?\d|train\s?\d|car|cars|truck|vehicle|plate|rego|logo|sign|signage|covid|check-?in|qr|portrait|selfie|people|person|crowd|protest|rally|wedding|noodles?|dumplings?|food|dish|menu|meal|beef|pork|chicken|lamb|soup|rice|cake|coffee|drink|restaurant|interior|screen|seat|cover|broken|cropped|platform \d|map|diagram|chart|document|ticket|poster|advert|stickers?|tiles?|vending|machine|graffiti|bins?|escalator|toilet|celebrations?|festivals?|festa|fiesta|fest|carnival|vigil|parades?|events?|concerts?|performers?|dancers?|dance|dragon boat|new year|monitors?|crt|computers?|television|display|close-?up|detail|plaque|works|construction|roadworks|sleepers|replacement|demolition|scaffold)/i;
const LIKE = /\b(street|road|town hall|park|gardens?|reserve|lakes?|river|creek|beach|bay|view|skyline|church|library|station|mall|centre|shopping|house|homes|heritage|bridge|hills?|island|wetlands?|swamp|valley|estate|aerial|panorama|main|pier|jetty|foreshore|lighthouse|falls)\b/i;
// Titles that are just a camera's file number ("IMG 4630", "DSC_0012") rarely show the place; kept only if they also name one.
// Species shots are titled by their Latin name ("Poropterus simsoni", "Pimelea axiflora ..."): plants and insects, not the place.
const SPECIES = /^[A-Z][a-z]+ (?!(?:area|plaza|villa|arena|via|vista|marina|ruins|views)\b)[a-z]{2,}(?:us|um|ae|ii|is|ps|ata|ensis|oni|a|i)\b/;
// Flickr imports keep the photo id in the title; they are mostly events and people unless the title names a place.
const FLICKR = /\(\d{9,}\)$/;
const CAMERA = /\b(IMG|DSC[NF]?|DSCF|P\d{3})[ _-]?\d{3,}/i;
const strip = (h) => String(h || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

/** pages: Commons API pages (formatversion 2) with imageinfo + extmetadata. Returns { hero, gallery } or null. */
export function pickPhotos(pages, max = 7) {
  const ok = [];
  for (const p of pages || []) {
    const i = p.imageinfo?.[0], m = i?.extmetadata || {};
    const lic = strip(m.LicenseShortName?.value);
    const title = p.title.replace(/^File:/, '').replace(/\.\w+$/, '');
    if (!i || i.width < 1400 || i.width < i.height || !LICENCE.test(lic) || SKIP.test(title) || /^\d{2,}\b/.test(title) || ((CAMERA.test(title) || FLICKR.test(title)) && !LIKE.test(title)) || (SPECIES.test(title) && !LIKE.test(title)) || !/\.(jpe?g|png|webp)$/i.test(p.title)) continue;
    ok.push({ title, thumb: String(i.thumburl || '').replace(/\?.*$/, ''), author: strip(m.Artist?.value).slice(0, 120) || 'Unknown', licence: lic,
      licenceUrl: m.LicenseUrl?.value || '', page: i.descriptionurl, score: (LIKE.test(title) ? 2 : 0) + (i.width >= 2400 ? 1 : 0), d: p.index ?? 0 });
  }
  // Best named subjects first, then the nearest; one photo per distinct title stem so a set of 10 near-identical shots counts once.
  ok.sort((a, b) => b.score - a.score || a.d - b.d);
  const seen = new Set(), out = [];
  for (const x of ok) { const k = x.title.replace(/[\d\s()_,.-]+$/g, '').toLowerCase(); if (seen.has(k)) continue; seen.add(k); const { score, d, ...rest } = x; out.push({ ...rest, named: score >= 2 }); }
  // The gallery keeps only photos whose title names a place-type subject; odd details (stickers, tiles) stay out.
  const clean = ({ named, ...x }) => x;
  return out.length ? { hero: clean(out[0]), gallery: out.slice(1).filter((x) => x.named).slice(0, max - 1).map(clean) } : null;
}

/** Re-applies today's skip rule to an already-cached pick, so a stricter rule takes effect without re-fetching. */
export function refilter(photos) {
  if (!photos) return null;
  const all = [photos.hero, ...(photos.gallery || [])].filter((x) => x && !SKIP.test(x.title) && !/^\d{2,}\b/.test(x.title) && !((CAMERA.test(x.title) || FLICKR.test(x.title)) && !LIKE.test(x.title)) && !(SPECIES.test(x.title) && !LIKE.test(x.title)));
  return all.length ? { hero: all[0], gallery: all.slice(1) } : null;
}
