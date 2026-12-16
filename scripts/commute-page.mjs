// /commute/: from home to where you are going (each an address, a tap on the map, or for "to" a common place), the
// trip time; then, for anyone thinking of moving, every suburb coloured by its trip to the same place.
// A shell; public/commute.js fills it. One question per row, big controls, the map always in view.
import { shell } from './travel.mjs';
import { T } from '../public/i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function commutePage(lang, { site = '' } = {}) {
  const zh = lang === 'zh', L = T[zh ? 'zh-Hans' : 'en'], W = L.cmp;
  // One row per end of the trip: a marker like the map's, the address box, and "tap on the map".
  const end = (k, label, ph) => `<div class="cmx-end" data-end="${k}"><span class="cmx-mk cmx-mk-${k}" aria-hidden="true"></span>
      <form class="cmx-search" data-end="${k}" role="search"><label for="cmx-${k}">${esc(label)}</label><input id="cmx-${k}" type="search" autocomplete="street-address" placeholder="${esc(ph)}"><button type="submit">${esc(W.searchBtn)}</button></form>
      <button type="button" class="cmx-pick" data-pick="${k}" aria-pressed="false">${esc(W.pickHere)}</button>
      <ul class="cmx-hits" data-hits="${k}" hidden></ul></div>`;
  const body = `
    <link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css" integrity="sha384-MinO0mNliZ3vwppuPOUnGa+iq619pfMhLVUXfC4LHwSCvF9H+6P/KO4Q7qBOYV5V" crossorigin="anonymous">
    <script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js" integrity="sha384-SYKAG6cglRMN0RVvhNeBY0r3FYKNOJtznwA0v7B5Vp9tr31xAHsZC0DqkQ/pZDmj" crossorigin="anonymous" defer></script>
    <div class="cmx">
      <section class="cmx-ask tv-box">
        <h1>${esc(W.h1)}</h1>
        <p class="cmx-intro">${esc(W.intro)}</p>
        <div class="cmx-trip">${end('from', W.from, W.fromPh)}${end('to', W.to, W.searchPh)}
          <select id="cmx-common" class="cmx-common" aria-label="${esc(W.common)}"><option value="">${esc(W.common)}…</option></select></div>
        <div class="cmx-mode" role="group" aria-label="${esc(W.modeLab)}">${[['pt', W.mPt], ['car', W.mCar], ['bike', W.mBike]].map(([k, t]) => `<button type="button" data-by="${k}" aria-pressed="${k === 'pt'}">${esc(t)}</button>`).join('')}</div>
        <div class="cmx-when" role="group" aria-label="${esc(W.when)}"><span>${esc(W.when)}</span>${['7', '8', '9', '10', 'sat'].map((k) => `<button type="button" data-when="${k}" aria-pressed="${k === '9'}">${esc(k === 'sat' ? W.whenSat : `${k}:00`)}</button>`).join('')}</div>
        <div class="cmx-answer" id="cmx-answer" aria-live="polite"></div>
      </section>
      <section class="cmx-out tv-box">
        <h2>${esc(W.moveH)}</h2>
        <p class="cmx-lab">${esc(W.step2)}</p>
        <div class="cmx-lims" id="cmp-lims" role="group" aria-label="${esc(W.step2)}"></div>
        <p class="cmx-res" id="cmp-res" aria-live="polite">${esc(W.pick)}</p><p class="cmx-hint" id="cmx-hint" hidden>${esc(W.listHint)}</p>
        <ol class="cmp-list" id="cmp-list"></ol>
        <details class="cmx-how"><summary>${esc(W.howH)}</summary><p>${esc(W.src)}</p><p>${esc(W.osm)}</p></details>
      </section>
      <div class="cmx-mapbox"><div id="cmp-map" class="cmx-map" role="img" aria-label="${esc(W.mapLabel)}"></div>
        <p class="cmx-banner" id="cmx-banner" hidden></p><div class="cmp-key" id="cmp-key"></div></div>
    </div>`;
  return shell({ lang, title: `${W.title} · ${L.title}`, desc: W.intro, path: '/commute/', site, nav: 'safety', script: '/commute.js',
    jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: W.title, inLanguage: zh ? 'zh-Hans' : 'en' }, body });
}
