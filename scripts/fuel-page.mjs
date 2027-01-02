// /fuel/: petrol, diesel and LPG prices at every Victorian station as a ranked list beside a map, with filters.
// public/fuel.js fills it from fuel-vic.json. The notice under the page is required word for word by the data's terms.
import { shell } from './travel.mjs';
import { T } from '../public/i18n.js';
import { TYPES } from '../public/lib/fuel.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const TERMS = 'https://service.vic.gov.au/find-services/transport-and-driving/servo-saver/help-centre/servo-saver-public-api/terms-and-acceptable-use-policy';

export function fuelPage(lang, { site = '' } = {}) {
  const zh = lang === 'zh', L = T[zh ? 'zh-Hans' : 'en'], W = L.fu;
  const body = `
    <link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css" integrity="sha384-MinO0mNliZ3vwppuPOUnGa+iq619pfMhLVUXfC4LHwSCvF9H+6P/KO4Q7qBOYV5V" crossorigin="anonymous">
    <script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js" integrity="sha384-SYKAG6cglRMN0RVvhNeBY0r3FYKNOJtznwA0v7B5Vp9tr31xAHsZC0DqkQ/pZDmj" crossorigin="anonymous" defer></script>
    <div class="ot dz fu">
      <section class="tv-box fu-tools"><header class="ot-head"><h1>${esc(W.h1)}</h1><p class="me-intro">${esc(W.intro)} <span id="fu-stamp"></span></p></header>
        <form class="fu-find" id="fu-find" role="search"><input id="fu-q" type="search" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="fu-hits" aria-autocomplete="list" placeholder="${esc(W.ph)}" aria-label="${esc(W.ph)}"><button type="button" class="me-btn ghost" data-fu-me>${esc(W.me)}</button>
          <ul id="fu-hits" class="fu-hits" role="listbox" hidden></ul></form>
        <div class="ot-tools fu-types" id="fu-types" role="group" aria-label="${esc(W.typeLab)}">${TYPES.map((t, i) => `<button type="button" data-fu-type="${t}" aria-pressed="${i === 0}">${esc(W.types[t])}</button>`).join('')}</div>
        <div class="ot-tools fu-where"><span class="fu-place"><small>${esc(W.near)}</small> <b id="fu-place">${esc(W.all)}</b></span><button type="button" class="fu-link" data-fu-clear hidden>${esc(W.clear)}</button>
          <label class="ot-sort" id="fu-within-l" hidden><span>${esc(W.withinLab)}</span> <select id="fu-within">${[2, 5, 10, 20].map((n) => `<option value="${n}"${n === 5 ? ' selected' : ''}>${esc(W.km.replace('{n}', n))}</option>`).join('')}<option value="0">${esc(W.any)}</option></select></label>
          <label class="ot-sort"><span>${esc(W.brandLab)}</span> <select id="fu-brand"><option value="">${esc(W.allBrands)}</option></select></label>
          <label class="ot-sort" id="fu-sort-l" hidden><span>${esc(W.sortLab)}</span> <select id="fu-sort"><option value="price">${esc(W.byPrice)}</option><option value="km">${esc(W.byKm)}</option></select></label></div>
      </section>
      <div class="dz-main"><div class="dz-left"><section class="tv-box fu-rank"><div class="fu-sum" id="fu-sum" aria-live="polite"></div>
        <div class="ot-tools fu-views" role="group" aria-label="${esc(W.viewLab)}">${['st', 'br'].map((v, i) => `<button type="button" data-fu-view="${v}" aria-pressed="${i === 0}">${esc(W.views[v])}</button>`).join('')}</div>
        <div id="fu-list"><p class="mut">…</p></div></section></div>
        <section class="tv-box dz-mapbox"><div class="fu-mapw"><div id="fu-map" class="dz-map" role="region" aria-label="${esc(W.mapLab)}"></div><button type="button" class="fu-here" data-fu-here hidden>${esc(W.here)}</button></div>
        <div class="me-key">${[1, 2, 3].map((k) => `<span><i class="fu-k${k}"></i>${esc(W.key[k])}</span>`).join('')}<span class="fu-lgm"><b class="md1"></b><b class="md2"></b><b class="md3"></b>${esc(W.medalsList)}</span></div></section></div>
      <section class="tv-box" id="fu-trend" hidden><h2>${esc(W.trendH)}</h2><div class="fu-chg" id="fu-chg"></div><div class="ot-tools fu-views fu-rng" id="fu-rng" role="group" aria-label="${esc(W.rngLab)}"></div><div id="fu-trend-c"></div><p class="mut fine" id="fu-trend-n"></p></section>
      <section class="tv-box ot-how"><details class="how-d"><summary><h2>${esc(W.howH)}</h2></summary>${W.how.map(([h, p]) => `<h3>${esc(h)}</h3><p>${esc(p)}</p>`).join('')}</details>
        <p class="fu-legal">${esc(W.notice)}<br>${esc(W.src)} <a href="${TERMS}" target="_blank" rel="noopener">${esc(W.terms)} ↗</a></p></section>
    </div>`;
  return shell({ lang, title: `${W.title} · ${L.title}`, desc: W.intro, path: '/fuel/', site, nav: 'safety', script: '/fuel.js', body,
    jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: W.title, description: W.intro, inLanguage: zh ? 'zh-Hans' : 'en' } });
}
