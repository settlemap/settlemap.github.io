// Static suburb pages: /vic/<slug>/ and /zh/vic/<slug>/ for every record in data/suburbs/vic/, plus an A–Z list
// at /vic/ and /zh/vic/. The page itself (layout, text, client script) lives in public/suburb/: template.html with
// <!--HEAD-->, <!--SSR--> and <!--REC--> placeholders, and render.js, which runs here and in the browser, so the
// summary sentence crawlers and AI assistants read is the same one people see.
import { readFileSync, existsSync } from 'node:fs';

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

/** The A–Z list of every suburb, plain HTML that works without the template's script. */
export function suburbIndex(kit, lang, site = '') {
  const zh = lang !== 'en';
  const title = zh ? '维州各区：安全、房租、交通和学校 · SettleMap' : 'Every Victorian suburb: safety, rent, transport and schools · SettleMap';
  const rows = [...kit.index].sort((a, b) => a[1].localeCompare(b[1]));
  const groups = Object.entries(Object.groupBy(rows, (r) => r[1][0].toUpperCase()));
  return `<!DOCTYPE html><html lang="${lang}" data-lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; script-src 'self'; object-src 'none'; base-uri 'self'"><meta name="referrer" content="strict-origin-when-cross-origin">
<title>${esc(title)}</title><meta name="description" content="${esc(zh ? `维州 ${rows.length} 个区，每个区一页：犯罪、房租、火车电车班次、学校、山火和洪水，数据都来自政府公开数据。` : `${rows.length} Victorian suburbs, one page each: crime, rent, train and tram services, schools, bushfire and flood, all from government open data.`)}">
${site ? `<link rel="canonical" href="${site}${zh ? '/zh' : ''}/vic/"><link rel="alternate" hreflang="en" href="${site}/vic/"><link rel="alternate" hreflang="zh-Hans" href="${site}/zh/vic/"><link rel="alternate" hreflang="x-default" href="${site}/vic/">` : ''}<link rel="stylesheet" href="/suburb/style.css"></head>
<body class="az"><header class="az-top"><a href="${zh ? '/zh/' : '/'}">SettleMap</a> <a href="${zh ? '/vic/' : '/zh/vic/'}" hreflang="${zh ? 'en' : 'zh-Hans'}">${zh ? 'English' : '中文'}</a></header><main><h1>${esc(zh ? '维州各区' : 'Victorian suburbs')}</h1>
${groups.map(([k, list]) => `<section><h2>${k}</h2><ul>${list.map(([id, name, pc]) => `<li><a href="${zh ? '/zh' : ''}/${id}/">${esc(name)}</a>${pc ? ` <small>${pc}</small>` : ''}</li>`).join('')}</ul></section>`).join('\n')}
</main></body></html>`;
}

/** Every page path (both languages), for the sitemap. */
export const suburbPaths = (kit) => kit.index.flatMap(([id]) => LANGS.map(([l]) => pathOf(id, l))).concat(['/vic/', '/zh/vic/']);
