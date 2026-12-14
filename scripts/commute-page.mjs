// /commute/: pick where you need to get to and how long you will travel; every suburb is coloured on a map and
// listed shortest first. A shell; public/commute.js fills it from /commute-vic.json. Built to be read by anyone:
// two big choices, plain sentences, the list first and the map beside it.
import { shell } from './travel.mjs';
import { T } from '../public/i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function commutePage(lang, { site = '' } = {}) {
  const zh = lang === 'zh', L = T[zh ? 'zh-Hans' : 'en'], W = L.cmp;
  const body = `
    <link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css">
    <script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js" defer></script>
    <div class="tv-wrap dr cmp">
      <header class="dr-head"><h1>${esc(W.h1)}</h1><p>${esc(W.intro)}</p></header>
      <section class="tv-box cmp-step" aria-labelledby="cmp-s1"><h2 id="cmp-s1"><span class="cmp-n">1</span>${esc(W.step1)}</h2><div class="cmp-dests" id="cmp-dests" role="group" aria-labelledby="cmp-s1"></div></section>
      <section class="tv-box cmp-step" aria-labelledby="cmp-s2"><h2 id="cmp-s2"><span class="cmp-n">2</span>${esc(W.step2)}</h2><div class="cmp-lims" id="cmp-lims" role="group" aria-labelledby="cmp-s2"></div></section>
      <section class="tv-box cmp-out" aria-live="polite"><h2 id="cmp-res">${esc(W.pick)}</h2><div class="cmp-grid"><ol class="cmp-list" id="cmp-list"></ol><div class="cmp-mapbox"><div id="cmp-map" class="cmp-map" role="img" aria-label="${esc(W.mapLabel)}"></div><div class="cmp-key" id="cmp-key"></div></div></div></section>
      <p class="mut fine cmp-src">${esc(W.src)}</p>
    </div>`;
  return shell({ lang, title: `${W.title} · ${L.title}`, desc: W.intro, path: '/commute/', site, nav: 'safety', script: '/commute.js',
    jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: W.title, inLanguage: zh ? 'zh-Hans' : 'en' }, body });
}
