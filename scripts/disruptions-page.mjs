// /disruptions/: train and tram disruptions on now and in the next 2 days, each with the stretch of line it covers,
// on one map and as a station diagram. public/disruptions.js fills it from disruptions-vic.json and lines-vic.json.
import { shell } from './travel.mjs';
import { T } from '../public/i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The two transport pages share a small tab bar. */
export const ptTabs = (zh, on) => { const L = T[zh ? 'zh-Hans' : 'en'].dz, b = zh ? '/zh' : '';
  return `<nav class="dz-tabs" aria-label="${esc(L.nav)}"><a href="${b}/disruptions/"${on === 'dz' ? ' aria-current="page"' : ''}>${esc(L.tabs.now)}</a><a href="${b}/ontime/"${on === 'ot' ? ' aria-current="page"' : ''}>${esc(L.tabs.ontime)}</a></nav>`; };

export function disruptionsPage(lang, { site = '' } = {}) {
  const zh = lang === 'zh', L = T[zh ? 'zh-Hans' : 'en'], W = L.dz;
  const body = `
    <link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css" integrity="sha384-MinO0mNliZ3vwppuPOUnGa+iq619pfMhLVUXfC4LHwSCvF9H+6P/KO4Q7qBOYV5V" crossorigin="anonymous">
    <script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js" integrity="sha384-SYKAG6cglRMN0RVvhNeBY0r3FYKNOJtznwA0v7B5Vp9tr31xAHsZC0DqkQ/pZDmj" crossorigin="anonymous" defer></script>
    <div class="ot dz">
      ${ptTabs(zh, 'dz')}
      <header class="tv-box ot-head"><h1>${esc(W.h1)}</h1><p class="me-intro">${esc(W.intro)}</p><p class="ot-stamp" id="dz-stamp"></p><p class="dz-sub"><a href="${zh ? '/zh' : ''}/disruptions.xml" type="application/rss+xml">${esc(W.rss)}</a></p></header>
      <section class="tv-box dz-status-box" aria-labelledby="dz-status-h"><h2 id="dz-status-h">${esc(W.statusH)}</h2><div id="dz-status" class="dz-status"></div></section>
      <section class="tv-box dz-am" id="dz-am" hidden aria-labelledby="dz-am-h"><h2 id="dz-am-h"></h2><ul id="dz-am-list" class="dz-am-l"></ul></section>
      <section class="tv-box dz-hist" id="dz-hist" hidden aria-labelledby="dz-hist-h"><h2 id="dz-hist-h">${esc(W.histH)}</h2><p class="mut" id="dz-hist-note"></p><ol id="dz-hist-list" class="dz-hist-l"></ol></section>
      <div class="dz-main"><div class="dz-left"><section class="tv-box"><div class="ot-tools" role="group" aria-label="${esc(W.modeLab)}">
        ${['all', 'train', 'tram'].map((m, i) => `<button type="button" data-dz-mode="${m}" aria-pressed="${i === 0}">${esc(W.modes[m])}</button>`).join('')}
        <label class="ot-sort">${esc(W.lineLab)} <select id="dz-line"><option value="">${esc(W.allLines)}</option></select></label></div></section>
      <div id="dz-list" aria-live="polite"><p class="mut">…</p></div></div><section class="tv-box dz-mapbox"><div id="dz-map" class="dz-map" role="img" aria-label="${esc(W.mapLab)}"></div>
        <div class="me-key"><span><i class="dz-k-hit"></i>${esc(W.keyHit)}</span><span><i class="dz-k-later"></i>${esc(W.keyLater)}</span><span><i class="dz-k-line"></i>${esc(W.keyLine)}</span><span><i class="dz-k-st"></i>${esc(W.keySt)}</span></div></section></div>
      <section class="tv-box ot-how"><details class="how-d"><summary><h2>${esc(W.howH)}</h2></summary>${W.how.map(([h, p]) => `<h3>${esc(h)}</h3><p>${esc(p)}</p>`).join('')}<p class="src">${esc(W.src)}</p></details></section>
    </div>`;
  return shell({ lang, title: `${W.title} · ${L.title}`, desc: W.intro, path: '/disruptions/', site, nav: 'safety', script: '/disruptions.js', body,
    jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: W.title, description: W.intro, inLanguage: zh ? 'zh-Hans' : 'en' } });
}
