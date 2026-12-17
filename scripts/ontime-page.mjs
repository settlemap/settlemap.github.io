// /ontime/: how on time Melbourne's trains, trams and buses really run, from our own count of the live feed,
// with the method in full. The method is in the HTML (readable without JavaScript); public/ontime.js fills the table.
import { shell } from './travel.mjs';
import { T } from '../public/i18n.js';
import { ptTabs } from './disruptions-page.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function ontimePage(lang, { site = '' } = {}) {
  const zh = lang === 'zh', L = T[zh ? 'zh-Hans' : 'en'], W = L.ot;
  const body = `
    <div class="ot">
      ${ptTabs(zh, 'ot')}
      <header class="tv-box ot-head"><h1>${esc(W.h1)}</h1><p class="me-intro">${esc(W.intro)}</p><p class="ot-stamp" id="ot-stamp"></p></header>
      <section class="tv-box"><div class="ot-tools" role="group" aria-label="${esc(W.modeLab)}">
        ${['train', 'tram', 'bus'].map((m, i) => `<button type="button" data-ot-mode="${m}" aria-pressed="${i === 0}">${esc(W.modes[m])}</button>`).join('')}
        <input type="search" id="ot-q" placeholder="${esc(W.searchPh)}" aria-label="${esc(W.searchPh)}">
        <label class="ot-sort">${esc(W.sortLab)} <select id="ot-sort">${Object.entries(W.sorts).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
      </div><div id="ot-table"><p class="mut">…</p></div></section>
      <section class="tv-box ot-how"><details class="how-d"><summary><h2>${esc(W.howH)}</h2></summary>${W.how.map(([h, p]) => `<h3>${esc(h)}</h3><p>${esc(p)}</p>`).join('')}
        <h3>${esc(W.dataH)}</h3><p>${esc(W.dataP)} <a href="/punctuality-lines-vic.json">punctuality-lines-vic.json</a> · <a href="/punctuality-vic.json">punctuality-vic.json</a></p>
        <p class="src">${esc(W.src)}</p></details></section>
    </div>`;
  return shell({ lang, title: `${W.title} · ${L.title}`, desc: W.intro, path: '/ontime/', site, nav: 'safety', script: '/ontime.js',
    jsonLd: { '@context': 'https://schema.org', '@type': 'Dataset', name: W.title, description: W.intro, inLanguage: zh ? 'zh-Hans' : 'en', license: 'https://creativecommons.org/licenses/by/4.0/', creator: { '@type': 'Organization', name: 'SettleMap Victoria' } }, body });
}
