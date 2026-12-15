// RSS 2.0 feed of the train and tram notices on /disruptions/, so people can follow them in a feed reader
// without an account. Built with each update from disruptions-vic.json; PTV's own words in the description.
import { T } from '../../public/i18n.js';

const x = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const name = (k, W) => { const [m, id] = k.split(':'); return m === 'tram' ? W.tram.replace('{r}', id) : id; };

export function dzFeed(data, { lang = 'en', site = '' } = {}) {
  const zh = lang === 'zh', L = T[zh ? 'zh-Hans' : 'en'], W = L.dz, page = `${site}${zh ? '/zh' : ''}/disruptions/`;
  const items = [...(data?.items || [])].sort((a, b) => Date.parse(b.start || 0) - Date.parse(a.start || 0)).map((i) => `<item>
<title>${x(`${W.kinds[i.kind] || W.kinds.other}: ${i.lines.map((k) => name(k, W)).join(', ')}`)}</title>
<link>${x(`${page}#d-${i.id}`)}</link>
<guid isPermaLink="false">${x(`${i.id}@${i.start || ''}`)}</guid>
${i.start ? `<pubDate>${new Date(i.start).toUTCString()}</pubDate>` : ''}
<description>${x([i.title, i.desc && i.desc !== i.title ? i.desc : ''].filter(Boolean).join('\n\n'))}</description>
</item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>${x(`${W.title} · ${L.title}`)}</title>
<link>${x(page)}</link>
<description>${x(W.intro)}</description>
<language>${zh ? 'zh-Hans' : 'en-AU'}</language>
${data?.updated ? `<lastBuildDate>${new Date(data.updated).toUTCString()}</lastBuildDate>` : ''}
<ttl>15</ttl>
${items}
</channel></rss>
`;
}
