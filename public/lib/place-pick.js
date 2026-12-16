// "Where do you need to get to?" as a dialog: type an address, or tap the map. Resolves { at: [lat, lng], name }
// or null when closed. Used by the compare page and the suburb page's commute card; /commute/ has it inline.
// words: { title, searchPh, searchBtn, tapMap, use, cancel, noHit, geoFail, osm, loading }.
import { geocode, reverse } from './commute-at.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function maplibre() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  return new Promise((ok, no) => {
    if (!document.querySelector('link[href*="maplibre-gl.css"]')) document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css" integrity="sha384-MinO0mNliZ3vwppuPOUnGa+iq619pfMhLVUXfC4LHwSCvF9H+6P/KO4Q7qBOYV5V" crossorigin="anonymous">');
    const s = document.createElement('script'); s.src = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js'; s.integrity = 'sha384-SYKAG6cglRMN0RVvhNeBY0r3FYKNOJtznwA0v7B5Vp9tr31xAHsZC0DqkQ/pZDmj'; s.crossOrigin = 'anonymous';
    s.onload = () => ok(window.maplibregl); s.onerror = no; document.head.append(s);
  });
}

export function pickPlace(words, { start } = {}) {
  return new Promise((done) => {
    const d = document.createElement('dialog'); d.className = 'pp';
    d.innerHTML = `<form method="dialog" class="pp-head"><h2>${esc(words.title)}</h2><button value="x" class="pp-x" aria-label="${esc(words.cancel)}">✕</button></form>
      <form class="pp-search" role="search"><input type="search" placeholder="${esc(words.searchPh)}" aria-label="${esc(words.searchPh)}" autocomplete="street-address"><button type="submit">${esc(words.searchBtn)}</button></form>
      <ul class="pp-hits" hidden></ul><p class="pp-tip">${esc(words.tapMap)}</p><div class="pp-map"></div>
      <div class="pp-foot"><span class="pp-name" aria-live="polite"></span><button type="button" class="pp-use" disabled>${esc(words.use)}</button></div>`;
    document.body.append(d); d.showModal();
    let chosen = null, map = null, marker = null, hits = [];
    const $ = (s) => d.querySelector(s);
    const set = (at, name) => {
      chosen = { at, name }; $('.pp-use').disabled = false; $('.pp-name').textContent = name || `${at[0].toFixed(4)}, ${at[1].toFixed(4)}`;
      if (map) { marker.setLngLat([at[1], at[0]]).addTo(map); map.easeTo({ center: [at[1], at[0]], zoom: Math.max(map.getZoom(), 13) }); }
    };
    const close = (v) => { d.close(); d.remove(); done(v); };
    d.addEventListener('cancel', (e) => { e.preventDefault(); close(null); });
    $('.pp-x').addEventListener('click', (e) => { e.preventDefault(); close(null); });
    $('.pp-use').addEventListener('click', () => close(chosen));
    $('.pp-search').addEventListener('submit', async (e) => {
      e.preventDefault();
      const q = $('.pp-search input').value.trim(); if (!q) return;
      const box = $('.pp-hits'); box.hidden = false; box.innerHTML = `<li class="mut">${esc(words.loading)}</li>`;
      try { hits = await geocode(q); } catch { box.innerHTML = `<li class="mut">${esc(words.geoFail)}</li>`; return; }
      if (hits.length === 1) { box.hidden = true; set(hits[0].at, hits[0].name); return; }
      box.innerHTML = hits.length ? hits.map((x, i) => `<li><button type="button" data-i="${i}">${esc(x.name)}</button></li>`).join('') + `<li class="pp-osm">${esc(words.osm)}</li>` : `<li class="mut">${esc(words.noHit)}</li>`;
    });
    $('.pp-hits').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { $('.pp-hits').hidden = true; set(hits[+b.dataset.i].at, hits[+b.dataset.i].name); } });
    maplibre().then((ml) => {
      const c = start || [-37.8136, 144.9631];
      map = new ml.Map({ container: $('.pp-map'), style: 'https://tiles.openfreemap.org/styles/positron', center: [c[1], c[0]], zoom: 10, attributionControl: { compact: true } });
      map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
      marker = new ml.Marker({ element: pinEl('to'), anchor: 'bottom' });
      map.getCanvas().style.cursor = 'crosshair';
      map.on('load', () => d.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
      // A tap names the spot by its street address, so the reader can see they picked the right place.
      map.on('click', (e) => {
        const at = [e.lngLat.lat, e.lngLat.lng]; set(at, ''); $('.pp-name').textContent = words.loading;
        reverse(at).then((name) => { if (chosen?.at === at) set(at, name); }).catch(() => { if (chosen?.at === at) set(at, ''); });
      });
    }).catch(() => { $('.pp-tip').hidden = true; $('.pp-map').hidden = true; });
  });
}

/** A map marker for one end of a trip: 'from' is a house on green, 'to' a flag on red. Same look everywhere. */
export function pinEl(kind = 'to') {
  // The map library sets its own transform on the element it is given, so the tilted pin sits inside a plain box.
  const el = document.createElement('div'); el.className = 'cmx-mkbox'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<span class="cmx-mk cmx-mk-${kind}"></span>`; return el;
}
