// /vic/records/ (and /zh/): what we record ourselves because no one else keeps it, since when, how many days so
// far, a daily chart once a record holds a week, and where to download every day's copy (the data-archive branch).
import { readFileSync } from 'node:fs';
import { shell } from './travel.mjs';
import { T } from '../public/i18n.js';
import { trainHoursByDay, airOverByDay, daysFrom } from './lib/records.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fill = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const ARCHIVE = 'https://github.com/settlemap/settlemap.github.io/tree/data-archive';
const MIN_DAYS = 7;

export function loadRecords(root) {
  const json = (f) => { try { return JSON.parse(readFileSync(new URL(`data/${f}`, root), 'utf8')); } catch { return null; } };
  return { dz: json('dz-history-vic.json'), air: json('air-history-vic.json'), pq: json('punctuality-lines-vic.json'), news: json('news-council.json') };
}

// Bars for the last 90 days, newest on the right; each bar has a title with its date and value.
function chart(series, label, zh) {
  const s = series.slice(-90), max = Math.max(...s.map((x) => x.v), 1), W = 600, H = 120, bw = W / s.length;
  const loc = zh ? 'zh-CN' : 'en-AU', day = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(loc, { day: 'numeric', month: 'short' });
  const bars = s.map((x, i) => { const h = Math.max(x.v ? 2 : 0, (x.v / max) * (H - 18)); return `<rect x="${(i * bw + bw * 0.15).toFixed(1)}" y="${(H - h).toFixed(1)}" width="${(bw * 0.7).toFixed(1)}" height="${h.toFixed(1)}"><title>${esc(`${day(x.d)}: ${label(x)}`)}</title></rect>`; }).join('');
  return `<figure class="rc-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label({ v: max }))}" preserveAspectRatio="none">${bars}</svg>`
    + `<figcaption><span>${esc(day(s[0].d))}</span><span>${esc(day(s.at(-1).d))}</span></figcaption></figure>`;
}

export function recordsPage(lang, { site = '', data = {}, now = Date.now() } = {}) {
  const zh = lang === 'zh', L = T[zh ? 'zh-Hans' : 'en'], W = L.rc, b = zh ? '/zh' : '', loc = zh ? 'zh-CN' : 'en-AU';
  const date = (iso) => (iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString(loc, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Australia/Melbourne' }) : '—');
  const box = (k, since, days, extra, series, label, link) => {
    const n = days === 1 ? W.day1 : fill(W.dayN, { n: days });
    return `<section class="tv-box rc" id="${k}"><h2>${esc(W.h[k])}</h2><p>${esc(W.what[k])}</p>`
      + `<p class="rc-since"><b>${esc(fill(W.since, { d: date(since) }))}</b> · ${esc(n)}${extra ? ` · ${esc(extra)}` : ''}</p>`
      + (!series ? '' : series.length >= MIN_DAYS ? chart(series, label, zh) : `<p class="mut">${esc(fill(W.wait, { n: MIN_DAYS }))}</p>`)
      + (link ? `<p><a href="${b}${link}">${esc(W.see)} →</a></p>` : '') + '</section>';
  };
  const { dz, air, pq, news } = data, out = [];
  if (dz?.since) {
    const s = trainHoursByDay(dz, { now });
    out.push(box('trains', dz.since, daysFrom(dz.since, now).length, fill(W.notices, { n: Object.keys(dz.items || {}).length }), s, (x) => fill(W.hours, { n: x.v }), '/disruptions/'));
  }
  if (air?.since) {
    const s = airOverByDay(air);
    out.push(box('air', air.since, s.length, '', s, (x) => fill(W.sites, { n: x.v }), null));
  }
  if (pq?.since) out.push(box('ontime', pq.since, pq.days || 0, fill(W.trips, { n: Object.values(pq.lines || {}).reduce((a, x) => a + (x.n || 0), 0).toLocaleString(loc) }), null, null, '/ontime/'));
  const nb = news?.councils && Object.values(news.councils);
  if (nb?.length) {
    // When we began saving, not the date of the oldest headline (the first feed read brings older items).
    const items = nb.flatMap((c) => c.items || []), first = news.since || news.updated;
    out.push(box('news', first, first ? daysFrom(first, now).length : 0, fill(W.headlines, { n: items.length }), null, null, null));
  }
  const intro = W.intro;
  const body = `
    <div class="tv-wrap dr cpg co">
      <header class="dr-head"><h1>${esc(W.title)}</h1><p>${esc(intro)}</p></header>
      ${out.join('')}
      <section class="tv-box"><h2>${esc(W.dlH)}</h2><p>${esc(W.dl)}</p><p><a href="${ARCHIVE}" target="_blank" rel="noopener">${esc(W.dlLink)} ↗</a></p><p class="src">${esc(W.licence)}</p></section>
    </div>`;
  return shell({ lang, title: `${W.title} · ${L.title}`, desc: intro, path: '/vic/records/', site, nav: 'safety', script: '/travel.js', body,
    jsonLd: { '@context': 'https://schema.org', '@type': 'Dataset', name: W.title, description: intro, inLanguage: zh ? 'zh-Hans' : 'en', url: `${site}${b}/vic/records/`, isAccessibleForFree: true, license: 'https://creativecommons.org/licenses/by/4.0/', creator: { '@type': 'Organization', name: 'SettleMap Victoria', url: `${site}/` } } });
}
