// /commute/: where do you need to get to (an address, a spot on the map, or a common place), and how long will you
// travel? Every suburb is coloured on the map and listed shortest first. A shell; public/commute.js fills it.
// Built so anyone can use it: one question at a time, big controls, plain sentences, the map always in view.
import { shell } from './travel.mjs';
import { T } from '../public/i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function commutePage(lang, { site = '' } = {}) {
  const zh = lang === 'zh', L = T[zh ? 'zh-Hans' : 'en'], W = L.cmp;
  const body = `
    <link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css">
    <script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js" defer></script>
    <div class="cmx">
      <section class="cmx-ask tv-box">
        <h1>${esc(W.h1)}</h1>
        <p class="cmx-intro">${esc(W.intro)}</p>
        <h2><span class="cmp-n">1</span>${esc(W.step1)}</h2>
        <form class="cmx-search" id="cmx-form" role="search"><label class="cmx-vh" for="cmx-q">${esc(W.searchPh)}</label>
          <input id="cmx-q" type="search" autocomplete="street-address" placeholder="${esc(W.searchPh)}"><button type="submit">${esc(W.searchBtn)}</button></form>
        <ul class="cmx-hits" id="cmx-hits" hidden></ul>
        <div class="cmx-or">
          <button type="button" class="cmx-pick" id="cmx-pick" aria-pressed="false">${esc(W.pickMap)}</button>
          <select id="cmx-common" class="cmx-common" aria-label="${esc(W.common)}"><option value="">${esc(W.common)}…</option></select>
        </div>
        <p class="cmx-dest" id="cmx-dest" aria-live="polite"></p>
        <h2><span class="cmp-n">2</span>${esc(W.step2)}</h2>
        <div class="cmx-lims" id="cmp-lims" role="group"></div>
      </section>
      <section class="cmx-out tv-box">
        <h2 class="cmx-res" id="cmp-res" aria-live="polite">${esc(W.pick)}</h2><p class="cmx-hint" id="cmx-hint" hidden>${esc(W.listHint)}</p>
        <ol class="cmp-list" id="cmp-list"></ol>
        <p class="mut fine cmp-src">${esc(W.src)}</p>
      </section>
      <div class="cmx-mapbox"><div id="cmp-map" class="cmx-map" role="img" aria-label="${esc(W.mapLabel)}"></div>
        <p class="cmx-banner" id="cmx-banner" hidden>${esc(W.picking)}</p><div class="cmp-key" id="cmp-key"></div></div>
    </div>`;
  return shell({ lang, title: `${W.title} · ${L.title}`, desc: W.intro, path: '/commute/', site, nav: 'safety', script: '/commute.js',
    jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: W.title, inLanguage: zh ? 'zh-Hans' : 'en' }, body });
}
