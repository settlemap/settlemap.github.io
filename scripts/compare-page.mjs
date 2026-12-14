// /compare/: up to five Victorian suburbs side by side. The page is a shell; public/compare.js reads the suburbs
// from the address (?s=brunswick,coburg) and fills the table from each suburb's record.
import { shell } from './travel.mjs';
import { T } from '../public/i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function comparePage(lang, { site = '' } = {}) {
  const zh = lang === 'zh', L = T[zh ? 'zh-Hans' : 'en'], W = L.cpg;
  const body = `
    <div class="tv-wrap dr cpg">
      <header class="dr-head"><h1>${esc(W.h1)}</h1><p>${esc(W.intro)}</p><p class="cpg-cm"><a href="${zh ? '/zh' : ''}/commute/">${esc(W.commuteLink)} →</a></p></header>
      <section class="tv-box cpg-pick" id="cpg-pick"><div class="cpg-chips" id="cpg-chips"></div>
        <div class="cpg-add"><input type="search" id="cpg-q" placeholder="${esc(W.search)}" aria-label="${esc(W.search)}" autocomplete="off" aria-controls="cpg-sug"><ul class="cpg-sug" id="cpg-sug" role="listbox"></ul></div>
        <p class="mut fine" id="cpg-msg" aria-live="polite"></p></section>
      <section class="tv-box cpg-out" id="cpg-out" aria-live="polite"><p class="mut">${esc(W.empty)}</p></section>
      <p class="mut fine cpg-src">${esc(W.src)}</p>
    </div>`;
  return shell({ lang, title: `${W.title} · ${L.title}`, desc: W.intro, path: '/compare/', site, nav: 'safety', script: '/compare.js',
    jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: W.title, inLanguage: zh ? 'zh-Hans' : 'en' }, body });
}
