// /me/: "my place this week". A shell; public/me.js fills it from the home saved on this device (the commute
// page's 'cm-home'), so nothing about the reader leaves their browser except the forecast's coordinates.
import { shell } from './travel.mjs';
import { T } from '../public/i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function mePage(lang, { site = '' } = {}) {
  const zh = lang === 'zh', L = T[zh ? 'zh-Hans' : 'en'], W = L.me;
  const box = (id, h) => `<section class="tv-box me-box" id="${id}"><h2>${esc(h)}</h2><div class="me-body"><p class="mut">…</p></div></section>`;
  const body = `
    <link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css" integrity="sha384-MinO0mNliZ3vwppuPOUnGa+iq619pfMhLVUXfC4LHwSCvF9H+6P/KO4Q7qBOYV5V" crossorigin="anonymous">
    <script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js" integrity="sha384-SYKAG6cglRMN0RVvhNeBY0r3FYKNOJtznwA0v7B5Vp9tr31xAHsZC0DqkQ/pZDmj" crossorigin="anonymous" defer></script>
    <div class="me">
      <header class="tv-box me-head"><h1>${esc(W.h1)}</h1><p class="me-intro">${esc(W.intro)}</p>
        <div class="me-home" id="me-home"><p class="mut">…</p></div></header>
      <div class="me-grid" id="me-grid" hidden>
        ${box('me-wx', W.wxH)}${box('me-pt', W.ptH)}${box('me-trip', W.tripH)}${box('me-near', W.nearH)}${box('me-fuel', L.fu.meH)}${box('me-fire', W.fireH)}${box('me-cal', W.calH)}${box('me-plot', W.plotH)}
      </div>
        <section class="tv-box me-box me-mapbox"><h2>${esc(W.mapH)}</h2><div id="me-map" class="me-map" role="img" aria-label="${esc(W.mapH)}"></div><div class="me-key" id="me-key"></div></section>
        <p class="me-app" id="me-app" hidden></p>
    </div>`;
  return shell({ lang, title: `${W.title} · ${L.title}`, desc: W.intro, path: '/me/', site, nav: 'safety', script: '/me.js',
    jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: W.title, inLanguage: zh ? 'zh-Hans' : 'en' }, body });
}
