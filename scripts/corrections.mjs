// /corrections/: every time a figure or statement on the site was wrong, what it said and what it says now,
// from content/corrections.json. Newest first. Add an entry in the same commit as the fix.
import { readFileSync } from 'node:fs';
import { shell } from './travel.mjs';
import { T } from '../public/i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function correctionsPage(lang, { site = '' } = {}) {
  const d = JSON.parse(readFileSync(new URL('../content/corrections.json', import.meta.url), 'utf8'));
  const zh = lang === 'zh', L = T[zh ? 'zh-Hans' : 'en'], W = L.cx;
  const day = (ymd) => new Date(`${ymd}T12:00:00`).toLocaleDateString(zh ? 'zh-CN' : 'en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
  const items = [...d.items].sort((a, b) => b.date.localeCompare(a.date));
  const body = `
    <div class="tv-wrap dr cpg">
      <header class="dr-head"><h1>${esc(W.h1)}</h1><p>${esc(W.intro)}</p><p class="mut fine">${esc(W.report)}</p></header>
      <section class="tv-box"><ol class="cx-list">${items.map((x) => `<li><p class="cx-d">${esc(day(x.date))} · <b>${esc(x.where[lang])}</b></p><dl><dt>${esc(W.was)}</dt><dd>${esc(x.was[lang])}</dd><dt>${esc(W.now)}</dt><dd>${esc(x.now[lang])}</dd></dl></li>`).join('')}</ol></section>
    </div>`;
  return shell({ lang, title: `${W.title} · ${L.title}`, desc: W.intro, path: '/corrections/', site, jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: W.title, inLanguage: zh ? 'zh-Hans' : 'en', dateModified: items[0]?.date }, script: '/travel.js', body });
}
