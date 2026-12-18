// Static suburb pages: /vic/<slug>/ and /zh/vic/<slug>/ for every record in data/suburbs/vic/, plus an A–Z list
// at /vic/ and /zh/vic/. The page itself (layout, text, client script) lives in public/suburb/: template.html with
// <!--HEAD-->, <!--SSR--> and <!--REC--> placeholders, and render.js, which runs here and in the browser, so the
// summary sentence crawlers and AI assistants read is the same one people see.
import { readFileSync, existsSync } from 'node:fs';
import { shell } from './travel.mjs';

// Schema.org wants a licence as a URL: the common open licences by name, anything else left out.
const LICENCE_URLS = { 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/', 'CC BY 3.0 AU': 'https://creativecommons.org/licenses/by/3.0/au/', 'CC BY 2.5 AU': 'https://creativecommons.org/licenses/by/2.5/au/', CC0: 'https://creativecommons.org/publicdomain/zero/1.0/', 'CC0 1.0': 'https://creativecommons.org/publicdomain/zero/1.0/' };
export const licenceUrl = (l) => (/^https?:/.test(l || '') ? l : LICENCE_URLS[(l || '').trim()]);

const LANGS = [['en', ''], ['zh-Hans', '/zh']];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function loadSuburbKit(root) {
  const tplDir = process.env.SUBURB_TPL ? new URL(`file://${process.env.SUBURB_TPL.replace(/\/?$/, '/')}`) : new URL('public/suburb/', root);
  if (!existsSync(new URL('template.html', tplDir)) || !existsSync(new URL('render.js', tplDir))) return null;
  const data = new URL('data/suburbs/', root);
  if (!existsSync(new URL('vic/index.json', data))) return null;
  return {
    template: readFileSync(new URL('template.html', tplDir), 'utf8'),
    render: await import(new URL('render.js', tplDir).href),
    sources: JSON.parse(readFileSync(new URL('sources.json', data), 'utf8')),
    index: JSON.parse(readFileSync(new URL('vic/index.json', data), 'utf8')).suburbs, // [id, name, postcode, band]
    record: (id) => JSON.parse(readFileSync(new URL(`${id}.json`, data), 'utf8')),
  };
}

const pathOf = (id, lang) => `${lang === 'en' ? '' : '/zh'}/${id}/`;

function head(rec, lang, kit, site) {
  const desc = kit.render.summary(rec, lang, kit.sources);
  const zh = lang !== 'en';
  const title = zh ? `${rec.name} 安全吗？犯罪、房租、交通和学校 · SettleMap` : `Is ${rec.name} safe? Crime, rent, transport and schools · SettleMap`;
  const url = `${site}${pathOf(rec.id, lang)}`;
  const tags = [`<title>${esc(title)}</title>`, `<meta name="description" content="${esc(desc)}">`,
    `<meta property="og:type" content="article">`, `<meta property="og:title" content="${esc(title)}">`, `<meta property="og:description" content="${esc(desc)}">`];
  if (rec.photos?.hero?.thumb) tags.push(`<meta property="og:image" content="${esc(rec.photos.hero.thumb)}">`);
  if (site) {
    tags.push(`<link rel="canonical" href="${url}">`, `<meta property="og:url" content="${url}">`,
      ...LANGS.map(([l]) => `<link rel="alternate" hreflang="${l}" href="${site}${pathOf(rec.id, l)}">`),
      `<link rel="alternate" hreflang="x-default" href="${site}${pathOf(rec.id, 'en')}">`);
    // Place for the suburb, Dataset for the figures on it, each figure's source named with its licence.
    const used = [...new Set(Object.values(rec.answers).map((a) => a?.source).concat(rec.renting?.source, rec.people?.source).filter(Boolean))];
    const ld = { '@context': 'https://schema.org', '@graph': [
      { '@type': 'Place', '@id': `${url}#place`, name: `${rec.name}, Victoria`, address: { '@type': 'PostalAddress', addressLocality: rec.name, addressRegion: 'VIC', postalCode: rec.postcode || undefined, addressCountry: 'AU' },
        geo: { '@type': 'GeoCoordinates', latitude: rec.centre[0], longitude: rec.centre[1] } },
      { '@type': 'Dataset', '@id': `${url}#data`, name: title, description: desc, url, inLanguage: lang, dateModified: rec.updated, spatialCoverage: { '@id': `${url}#place` },
        // Sources are CreativeWork, not Dataset: a nested Dataset would need its own description and creator.
        isBasedOn: used.map((k) => kit.sources[k]).filter(Boolean).map((s) => ({ '@type': 'CreativeWork', name: s.name, url: s.url, license: licenceUrl(s.licence) })),
        license: 'https://creativecommons.org/licenses/by/4.0/', creator: { '@type': 'Organization', name: 'SettleMap Victoria', url: `${site}/` } },
    ] };
    tags.push(`<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`);
  }
  return tags.join('\n');
}

/** One page as HTML. */
export function suburbPage(rec, lang, kit, site = '') {
  return kit.template
    .replace('lang="en"', `lang="${lang}"`).replace('data-lang="en"', `data-lang="${lang}"`)
    .replace('<!--HEAD-->', () => head(rec, lang, kit, site))
    .replace('<!--SSR-->', () => kit.render.ssr(rec, lang, kit.sources))
    .replace('<!--REC-->', () => JSON.stringify(rec).replace(/</g, '\\u003c'));
}

/** The A–Z list of every suburb, in the site's own frame: a filter box and letter jumps on top, plain links below
 *  that work without any script. */
export function suburbIndex(kit, lang, site = '') {
  const zh = lang !== 'en', base = zh ? '/zh' : '';
  const rows = [...kit.index].sort((a, b) => a[1].localeCompare(b[1]));
  const groups = Object.entries(Object.groupBy(rows, (r) => r[1][0].toUpperCase()));
  const W = zh
    ? { title: '维州各区：安全、房租、交通和学校', h1: '维州各区', intro: `${rows.length.toLocaleString()} 个区，每个区一页：安全、房租、交通、学校，还有附近的动物。`, find: '按区名或邮编找', none: '没有对得上的区。', jump: '按字母跳转' }
    : { title: 'Every Victorian suburb: safety, rent, transport and schools', h1: 'Victorian suburbs', intro: `${rows.length.toLocaleString()} suburbs, one page each: safety, rent, transport, schools and the animals around.`, find: 'Filter by name or postcode', none: 'No suburb matches.', jump: 'Jump to a letter' };
  const body = `
    <div class="tv-wrap dr az">
      <header class="dr-head"><h1>${esc(W.h1)}</h1><p>${esc(W.intro)}</p>
        <input type="search" id="az-q" class="az-q" placeholder="${esc(W.find)}" aria-label="${esc(W.find)}" autocomplete="off" enterkeyhint="search">
        <nav class="az-jump" aria-label="${esc(W.jump)}">${groups.map(([k]) => `<a href="#az-${k}">${k}</a>`).join('')}</nav></header>
      <section class="tv-box az-box"><p class="mut az-none" id="az-none" hidden>${esc(W.none)}</p>
${groups.map(([k, list]) => `<div class="az-g" id="az-${k}"><h2>${k}</h2><ul>${list.map(([id, name, pc]) => `<li data-q="${esc((name + ' ' + (pc || '')).toLowerCase())}"><a href="${base}/${id}/">${esc(name)}</a>${pc ? ` <small>${pc}</small>` : ''}</li>`).join('')}</ul></div>`).join('\n')}
      </section>
    </div>`;
  return shell({ lang: zh ? 'zh' : 'en', title: `${W.title} · SettleMap`, desc: W.intro, path: '/vic/', site, nav: 'safety', script: '/az.js',
    jsonLd: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: W.h1, inLanguage: zh ? 'zh-Hans' : 'en' }, body });
}

/** Every page path (both languages), for the sitemap. */
export const suburbPaths = (kit) => kit.index.flatMap(([id]) => LANGS.map(([l]) => pathOf(id, l))).concat(['/vic/', '/zh/vic/']);
