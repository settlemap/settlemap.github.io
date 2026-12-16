// RSS 2.0 feed per council: PTV notices on the train and tram lines that serve the council, and the council's
// own news headlines where it publishes a feed. Built with each update from disruptions-vic.json and
// news-council.json, so people can follow their area in a feed reader without an account.
import { T } from '../../public/i18n.js';

const x = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const name = (k, W) => { const [m, id] = k.split(':'); return m === 'tram' ? W.tram.replace('{r}', id) : id; };

/** c: a council from councils() with lines and news; dz: disruptions-vic.json. */
export function councilFeed(c, dz, { lang = 'en', site = '' } = {}) {
  const zh = lang === 'zh', L = T[zh ? 'zh-Hans' : 'en'], W = L.dz, C = L.co, b = zh ? '/zh' : '';
  const page = `${site}${b}/vic/council/${c.slug}/`, lines = new Set(c.lines || []);
  const notices = (dz?.items || []).filter((i) => i.lines?.some((l) => lines.has(l))).map((i) => ({
    title: `${W.kinds[i.kind] || W.kinds.other}: ${i.lines.filter((l) => lines.has(l)).map((k) => name(k, W)).join(', ')}`,
    link: `${site}${b}/disruptions/#d-${i.id}`, guid: `${i.id}@${i.start || ''}`, date: i.start,
    desc: [i.title, i.desc && i.desc !== i.title ? i.desc : ''].filter(Boolean).join('\n\n'),
  }));
  const news = (c.news?.items || []).slice(0, 20).map((n) => ({ title: n.title, link: n.link, guid: n.link, date: n.date, desc: '' }));
  const items = [...notices, ...news].sort((p, q) => Date.parse(q.date || 0) - Date.parse(p.date || 0)).map((i) => `<item>
<title>${x(i.title)}</title>
<link>${x(i.link)}</link>
<guid isPermaLink="false">${x(i.guid)}</guid>
${i.date ? `<pubDate>${new Date(i.date).toUTCString()}</pubDate>` : ''}
${i.desc ? `<description>${x(i.desc)}</description>` : ''}
</item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>${x(`${c.name} · ${L.title}`)}</title>
<link>${x(page)}</link>
<description>${x(C.feedDesc)}</description>
<language>${zh ? 'zh-Hans' : 'en-AU'}</language>
${dz?.updated ? `<lastBuildDate>${new Date(dz.updated).toUTCString()}</lastBuildDate>` : ''}
<ttl>15</ttl>
${items}
</channel></rss>
`;
}
