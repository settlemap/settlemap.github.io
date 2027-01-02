// /fuel/: every Victorian station's price, ranked, beside a map. Filters: fuel, place and distance, brand, order.
import { T } from './i18n.js';
import { rank, summary, thirds, brands, typesIn, podium, change, unpriced, where, nameOf } from './lib/fuel.js';
import { searchSuburbs } from './lib/suburb-search.js';
import { addFuelLayers, features, hoverTag, showTop, tagEdge, COLOURS } from './lib/fuel-map.js';
import { geocode } from './lib/commute-at.js';

const zh = location.pathname.startsWith('/zh/'), L = T[zh ? 'zh-Hans' : 'en'], W = L.fu, loc = zh ? 'zh-CN' : 'en-AU';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const getJ = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const q = new URLSearchParams(location.search), PAGE = 20;
const money = (v) => v.toFixed(1), kms = (v) => fill(W.kmAway, { km: v < 10 ? v.toFixed(1) : Math.round(v) });
const dt = (iso, o) => new Date(iso).toLocaleString(loc, { timeZone: 'Australia/Melbourne', ...o });

let all = [], rows = [], none = [], top = new Map(), type = 'U91', place = null, view = 'st', shown = PAGE, sel = '', map = null, ready = false, mark = null;

function compute() {
  const at = place?.at || null, within = at && !place.box ? +$('#fu-within').value : 0;
  rows = rank(all, { type, at, within, box: place?.box, brand: $('#fu-brand').value, sort: at ? $('#fu-sort').value : 'price' });
  top = podium(rows);
  none = unpriced(all, { at, within, box: place?.box, brand: $('#fu-brand').value });
}
const lastOf = (r) => (r.l?.p[type] != null ? fill(W.last, { p: money(r.l.p[type]), d: dt(r.l.u[type], { day: 'numeric', month: 'short' }) }) : '');
function stationRow(r, i, band) {
  const go = r.at ? `https://www.google.com/maps/dir/?api=1&destination=${r.at[0]},${r.at[1]}` : '';
  return `<li class="fu-s${r.id === sel ? ' sel' : ''}" data-id="${esc(r.id)}"><span class="fu-n${top.has(r.id) ? ` md${top.get(r.id)}` : ''}">${band ? i + 1 : ''}</span>
    <div class="fu-b"><button type="button" class="fu-name" data-fu-go="${esc(r.id)}"${r.at ? '' : ' disabled'}>${esc(nameOf(r, zh))}</button><small>${esc([r.km != null ? kms(r.km) : r.at ? '' : W.noKm, where(r)].filter(Boolean).join(' · '))}</small>
      ${r.price == null && lastOf(r) ? `<small>${esc(lastOf(r))}</small>` : ''}<small>${r.u[type] ? esc(fill(W.set, { t: dt(r.u[type], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) })) : ''}${go ? `${r.u[type] ? ' · ' : ''}<a href="${go}" target="_blank" rel="noopener">${esc(W.go)} ↗</a>` : ''}</small></div>
    ${band ? `<span class="fu-p b${band(r.price)}"><b>${money(r.price)}</b><small>${esc(W.unit)}</small></span>` : '<span class="fu-p"><b>–</b></span>'}</li>`;
}
function draw() {
  compute();
  const s = summary(rows), band = thirds(rows), near = !!place;
  $('#fu-place').textContent = place ? place.name : W.all;
  $('[data-fu-clear]').hidden = !near; $('#fu-within-l').hidden = !near || !!place.box; $('#fu-sort-l').hidden = !near;
  document.querySelectorAll('[data-fu-type]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.fuType === type)));
  document.querySelectorAll('[data-fu-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.fuView === view)));
  $('#fu-sum').innerHTML = s ? `<div class="fu-figs">${[['low', s.low, 1], ['mid', s.mid, 2], ['high', s.high, 3]].map(([k, v, b]) => `<div><small>${esc(W[k])}</small><b class="b${b}">${money(v)}</b></div>`).join('')}</div><p class="mut">${esc(fill(W.count, { n: s.n.toLocaleString(loc) }))}${s.save >= 0.5 ? `${zh ? '。' : '. '}${esc(fill(W.save, { s: s.save.toFixed(2) }))}` : ''}</p>` : '';
  const open = !rows.length || !!$('#fu-brand').value, noneHtml = none.length ? `<details class="fu-none"${open ? ' open' : ''}><summary>${esc(fill(W.noPrH, { n: none.length }))}</summary><p class="mut fine">${esc(W.noPr)}</p><ol class="fu-l">${none.map((r) => stationRow(r)).join('')}</ol></details>` : '';
  if (!rows.length) $('#fu-list').innerHTML = noneHtml || `<p class="ot-empty">${esc(W.none)}</p>`;
  else if (view === 'br') {
    const b = brands(rows);
    $('#fu-list').innerHTML = b.length ? `<p class="mut fine">${esc(W.brNote)}</p><ol class="fu-l">${b.map((x, i) => `<li class="fu-s"><span class="fu-n">${i + 1}</span><div class="fu-b"><button type="button" class="fu-name" data-fu-brand="${esc(x.name)}">${esc(x.name)}</button><small>${esc(fill(W.brN, { n: x.n }))} · ${esc(fill(W.brLow, { p: money(x.low) }))}</small></div><span class="fu-p"><b>${money(x.mid)}</b><small>${esc(W.unit)}</small></span></li>`).join('')}</ol>` : `<p class="ot-empty">${esc(W.brNone)}</p>`;
  } else {
    const left = rows.length - shown;
    $('#fu-list').innerHTML = `<ol class="fu-l">${rows.slice(0, shown).map((r, i) => stationRow(r, i, band)).join('')}</ol>${left > 0 ? `<button type="button" class="me-btn ghost fu-more" data-fu-more>${esc(fill(W.more, { n: Math.min(PAGE, left) }))}</button>` : ''}${noneHtml}`;
  }
  paint(band);
}
// The view (fuel, suburb) goes in the address so a link opens the same list; a home or typed address never does.
function url() {
  const p = new URLSearchParams(); if (type !== 'U91') p.set('f', type); if (place?.slug) p.set('s', place.slug);
  history.replaceState(null, '', p.size ? `?${p}` : location.pathname);
  document.querySelectorAll('#lang a').forEach((a) => { a.search = location.search; });
}

function paint(band = thirds(rows), fit = true) {
  if (!ready) return;
  const fc = features(rows, band, none), f = fc.features; map.getSource('fu').setData(fc); showTop(map, rows, top, band); pickDot(); point(null);
  if (mark) { mark.remove(); mark = null; }
  if (place && !place.box) { const el = document.createElement('div'); el.className = 'cmx-mkbox'; el.innerHTML = '<span class="cmx-mk cmx-mk-from"></span>'; mark = new window.maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([place.at[1], place.at[0]]).addTo(map); }
  $('[data-fu-here]').hidden = true;
  if (!fit || place?.box) return;
  // "Any distance" from a place: start on its surroundings, not the whole state.
  const within = place ? +$('#fu-within').value || 20 : 0;
  const pts = place ? [[place.at[1] - within / 88, place.at[0] - within / 111], [place.at[1] + within / 88, place.at[0] + within / 111]] : $('#fu-brand').value && f.length ? f.map((x) => x.geometry.coordinates) : [[144.55, -38.15], [145.45, -37.5]];
  const b = pts.reduce((a, [x, y]) => [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[2], x), Math.max(a[3], y)], [180, 90, -180, -90]);
  map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 30, maxZoom: 14, duration: 0 });
}
function pickDot() { if (ready) map.setFilter('fu-sel', ['==', ['get', 'id'], sel]); }
// Side by side with the map: a line joins the row under the pointer to its station.
let hover = null, svg = null;
const MOUSE = matchMedia('(hover: hover)').matches;
// From either side: the row under the pointer, or the station under it on the map (id).
function point(row, id = row?.dataset.id || '') {
  if (!MOUSE || !ready) return;
  hover?.classList.remove('hov'); hover = row; row?.classList.add('hov');
  const r = id && [...rows, ...none].find((x) => x.id === id);
  hoverTag(map, r || null, r?.price == null ? 0 : thirds(rows)(r.price), top.get(id) || 0, r?.price ?? null); link();
}
function link() {
  const r = hover?.isConnected && ready && innerWidth >= 900 ? [...rows, ...none].find((x) => x.id === hover.dataset.id) : null;
  if (!r?.at) { svg?.classList.remove('on'); return; }
  if (!svg) { document.body.insertAdjacentHTML('beforeend', '<svg id="link" aria-hidden="true"><line/><circle r="4.5"/></svg>'); svg = $('#link'); }
  const c = hover.getBoundingClientRect(), x2 = c.right, head = document.querySelector('header').getBoundingClientRect().bottom;
  const mid = Math.min(c.bottom - 18, Math.max(c.top + 18, map.getContainer().getBoundingClientRect().top + map.project([r.at[1], r.at[0]]).y)), e = tagEdge(map, r, x2, mid, top.get(r.id));
  svg.classList.toggle('on', e.in && e.y > head && mid > head);
  for (const [n, a] of [['line', { x1: e.x, y1: e.y, x2, y2: mid }], ['circle', { cx: x2, cy: mid }]]) for (const k in a) svg.querySelector(n).setAttribute(k, a[k]);
  svg.style.setProperty('--c', COLOURS[r.price == null ? 0 : thirds(rows)(r.price)]);
}
document.addEventListener('mouseover', (e) => { if (e.target.closest('#fu-map')) return; const s = e.target.closest('.fu-s'); if (s !== hover || !s) point(s); });
document.addEventListener('focusin', (e) => { if (e.target.matches('.fu-name:focus-visible')) point(e.target.closest('.fu-s')); });
addEventListener('scroll', link, { passive: true }); addEventListener('resize', link);
function select(id, from) {
  const r = [...rows, ...none].find((x) => x.id === id); if (!r) return;
  sel = id;
  if (from === 'map' && r.price == null) { if (view !== 'st') { view = 'st'; draw(); } document.querySelector('.fu-none')?.setAttribute('open', ''); }
  else if (from === 'map') {
    const i = rows.indexOf(r); if (view !== 'st' || i >= shown) { view = 'st'; shown = Math.max(shown, Math.ceil((i + 1) / PAGE) * PAGE); draw(); }
  }
  document.querySelectorAll('.fu-s').forEach((el) => el.classList.toggle('sel', el.dataset.id === id));
  pickDot();
  if (!ready) return;
  document.querySelector('#fu-map .maplibregl-popup')?.remove();
  new window.maplibregl.Popup({ maxWidth: '260px', offset: 12 }).setLngLat([r.at[1], r.at[0]]).setHTML(`<b>${esc(nameOf(r, zh))}</b>${r.price == null ? `<p>${esc(lastOf(r) || W.noPr)}</p>` : `<p class="fu-pop"><b>${money(r.price)}</b> ${esc(W.unit)}</p>`}<p class="mut">${esc(where(r))}</p>`).addTo(map);
  if (from === 'map') { if (innerWidth >= 900) document.querySelector('.fu-s.sel')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
  map.easeTo({ center: [r.at[1], r.at[0]], zoom: Math.max(map.getZoom(), 14) });
  if (innerWidth < 900) $('#fu-map').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function initMap() {
  const ml = window.maplibregl; if (!ml || map) return;
  map = new ml.Map({ container: 'fu-map', style: 'https://tiles.openfreemap.org/styles/positron', center: [144.96, -37.81], zoom: 9, attributionControl: { compact: true }, cooperativeGestures: innerWidth < 900 });
  map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
  // After the reader moves the map (not when we do), offer the stations now in view.
  map.on('moveend', (e) => { if (e.originalEvent && all.length) $('[data-fu-here]').hidden = false; });
  map.on('load', () => {
    addFuelLayers(map, (id) => select(id, 'map'), (id) => point(id ? document.querySelector(`.fu-s[data-id="${id}"]`) : null, id));
    document.querySelector('#fu-map .maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
    map.on('render', link);
    ready = true; if (all.length) paint();
  });
}

// One line a day for the picked fuel, once there are enough days to show a direction.
let hist = null, span0 = 30;
function trend() {
  const every = Object.entries(hist?.days || {}).filter(([, v]) => v[type]), ch = change(hist?.days, type), last = every.length && Date.parse(every.at(-1)[0]);
  $('#fu-chg').innerHTML = ['week', 'month'].filter((k) => ch[k] != null).map((k) => `<div><small>${esc(W.chg[k])}</small><b class="${ch[k] > 0 ? 'b3' : ch[k] < 0 ? 'b1' : ''}">${esc(ch[k] ? fill(W.chg[ch[k] > 0 ? 'up' : 'down'], { n: Math.abs(ch[k]).toFixed(1) }) : W.chg.same)}</b></div>`).join('');
  // A longer period is offered once our record reaches past the shorter one.
  const age = every.length ? (last - Date.parse(every[0][0])) / 864e5 : 0, rs = [30, 90, 365].filter((n, i, a) => !i || age > a[i - 1]); if (!rs.includes(span0)) span0 = 30;
  $('#fu-rng').innerHTML = rs.length > 1 ? rs.map((n) => `<button type="button" data-fu-rng="${n}" aria-pressed="${n === span0}">${esc(W.rng[n])}</button>`).join('') : '';
  const d = every.filter(([k]) => last - Date.parse(k) <= span0 * 864e5).map(([k, v]) => [k, v[type][1]]);
  $('#fu-trend').hidden = d.length < 7; if (d.length < 7) return;
  // Drawn at the box's own width, so the labels stay readable on a phone.
  const v = d.map((x) => x[1]), lo = Math.min(...v), hi = Math.max(...v), span = Math.max(hi - lo, 4), w = Math.max(280, Math.min(760, $('#fu-trend-c').clientWidth || 640)), h = 150;
  const t0 = Date.parse(d[0][0]), t1 = Date.parse(d.at(-1)[0]), x = (k) => 44 + ((Date.parse(k) - t0) / (t1 - t0)) * (w - 100), y = (p) => 16 + (1 - (p - lo) / span) * (h - 46);
  const day = (k) => dt(`${k}T12:00:00+10:00`, { day: 'numeric', month: 'short' });
  $('#fu-trend-c').innerHTML = `<svg viewBox="0 0 ${w} ${h}" style="max-width:${w}px" role="img" aria-label="${esc(`${W.trendH}: ${day(d[0][0])} ${money(v[0])}, ${day(d.at(-1)[0])} ${money(v.at(-1))}`)}">`
    + [...new Set([lo, hi])].map((p) => `<line x1="44" x2="${w - 56}" y1="${y(p)}" y2="${y(p)}" class="g"/><text x="38" y="${y(p) + 4}" text-anchor="end">${money(p)}</text>`).join('')
    + `<polyline points="${d.map(([k, p]) => `${x(k).toFixed(1)},${y(p).toFixed(1)}`).join(' ')}"/>${d.map(([k, p]) => `<circle cx="${x(k).toFixed(1)}" cy="${y(p).toFixed(1)}" r="9" class="hit"><title>${esc(day(k))}: ${money(p)}</title></circle>`).join('')}`
    + `<circle cx="${x(d.at(-1)[0])}" cy="${y(v.at(-1))}" r="4"/><text x="${w - 50}" y="${y(v.at(-1)) + 4}" class="now">${money(v.at(-1))}</text><text x="44" y="${h - 6}">${esc(day(d[0][0]))}</text><text x="${w - 56}" y="${h - 6}" text-anchor="end">${esc(day(d.at(-1)[0]))}</text></svg>`;
  $('#fu-trend-n').textContent = fill(W.trendNote, { d: day(hist.since) });
}

function brandList() {
  const n = new Map(); for (const s of all) if (s.b) n.set(s.b, (n.get(s.b) || 0) + 1);
  const keep = $('#fu-brand').value;
  $('#fu-brand').innerHTML = `<option value="">${esc(W.allBrands)}</option>${[...n].sort((a, b) => a[0].localeCompare(b[0])).map(([b, c]) => `<option value="${esc(b)}">${esc(b)} (${c})</option>`).join('')}`;
  $('#fu-brand').value = keep;
}
const again = () => { shown = PAGE; sel = ''; document.querySelector('#fu-map .maplibregl-popup')?.remove(); url(); draw(); };
// Search box: suburbs and postcodes as you type; anything else can be looked up as an address, only when asked.
let subs = null, hits = [];
const closeHits = () => { $('#fu-hits').hidden = true; $('#fu-q').setAttribute('aria-expanded', 'false'); };
const openHits = (html) => { $('#fu-hits').innerHTML = html; $('#fu-hits').hidden = false; $('#fu-q').setAttribute('aria-expanded', 'true'); };
const say = (t) => openHits(`<li class="mut">${esc(t)}</li>`);
const list = () => openHits(hits.map((h, i) => `<li role="option"><button type="button" data-fu-hit="${i}">${esc(h.addr ? fill(W.addr, { q: h.addr }) : h.name)}${h.postcode ? ` <small>${esc(h.postcode)}</small>` : ''}</button></li>`).join(''));
async function suggest() {
  const q0 = $('#fu-q').value.trim(); if (!q0) { closeHits(); return; }
  subs ||= (await getJ('/suburbs/vic/index.json'))?.suburbs || [];
  if ($('#fu-q').value.trim() !== q0) return;
  hits = searchSuburbs(subs, q0, 6).map((h) => ({ name: h.name, postcode: h.postcode, slug: h.id.split('/').pop() }));
  if (q0.length > 3 && !/^\d+$/.test(q0)) hits.push({ addr: q0 });
  if (hits.length) list(); else say(W.noHit);
}
async function lookUp(text) {
  say(W.wait);
  const got = await geocode(text).catch(() => []);
  hits = got.slice(0, 5); if (!hits.length) say(W.noHit); else if (hits.length === 1) go(hits[0]); else list();
}
async function go(h) {
  const at = h.at || (await getJ(`/suburbs/vic/${h.slug}.json`))?.centre; if (!at) { say(W.noHit); return; }
  place = { at, name: h.name, slug: h.slug }; $('#fu-q').value = ''; closeHits(); $('#fu-within').value = '5'; again(); widen();
}
// Few stations around (small towns): widen rather than show an empty list.
function widen() { for (const v of ['20', '0']) if (place && !rows.length) { $('#fu-within').value = v; draw(); } }
$('#fu-q').addEventListener('input', suggest);
$('#fu-find').addEventListener('submit', (e) => { e.preventDefault(); const h = hits[0]; if (!$('#fu-q').value.trim() || !h) return; if (h.addr) lookUp(h.addr); else go(h); });
$('#fu-find').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeHits(); return; }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const all = [$('#fu-q'), ...document.querySelectorAll('#fu-hits button')], i = all.indexOf(document.activeElement);
  if (i < 0 || all.length < 2) return; e.preventDefault(); all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus();
});
document.addEventListener('click', async (e) => {
  const g = (k) => e.target.closest(`[data-fu-${k}]`);
  let b;
  if ((b = g('type'))) { type = b.dataset.fuType; save('fu-type', type); again(); trend(); }
  else if ((b = g('rng'))) { span0 = +b.dataset.fuRng; trend(); $(`[data-fu-rng="${span0}"]`)?.focus(); }
  else if ((b = g('view'))) { view = b.dataset.fuView; draw(); }
  else if (g('more')) { const n = shown; shown += PAGE; draw(); document.querySelectorAll('.fu-name')[n]?.focus({ preventScroll: true }); }
  else if ((b = g('brand'))) { $('#fu-brand').value = b.dataset.fuBrand; view = 'st'; again(); }
  else if (g('clear')) { place = null; again(); }
  else if ((b = g('hit'))) { const h = hits[+b.dataset.fuHit]; if (h.addr) lookUp(h.addr); else go(h); }
  else if (g('me')) navigator.geolocation?.getCurrentPosition((p) => go({ at: [p.coords.latitude, p.coords.longitude], name: W.mePlace }), () => say(W.meFail), { timeout: 10e3, maximumAge: 300e3 });
  else if (g('here')) { const m = map.getBounds(), c = map.getCenter(); place = { at: [c.lat, c.lng], name: W.hereName, box: [m.getWest(), m.getSouth(), m.getEast(), m.getNorth()] }; again(); }
  else if ((b = g('go'))) select(b.dataset.fuGo, 'list');
  else if ((b = e.target.closest('.fu-s')) && !e.target.closest('a') && !String(getSelection())) select(b.dataset.id, 'list');
  else if (!e.target.closest('#fu-find')) closeHits();
});
for (const id of ['#fu-within', '#fu-brand', '#fu-sort']) $(id).addEventListener('change', again);

(async () => {
  const slug = (q.get('s') || '').replace(/[^a-z0-9-]/g, ''), home = read('cm-home');
  const [d, h, sub] = await Promise.all([getJ('/fuel-vic.json'), getJ('/fuel-history-vic.json'), slug ? getJ(`/suburbs/vic/${slug}.json`) : null]);
  if (!d?.stations?.length) { $('.fu-tools').hidden = true; $('.fu .dz-main').hidden = true; $('#fu-stamp').innerHTML = `<b>${esc(W.fail)}</b>`; return; }
  all = d.stations; hist = h;
  const have = typesIn(all); document.querySelectorAll('[data-fu-type]').forEach((b) => { b.hidden = !have.includes(b.dataset.fuType); });
  type = [q.get('f'), read('fu-type'), 'U91'].find((t) => have.includes(t)) || have[0];
  // A suburb in the link first, then the home saved on this device, else the whole state.
  if (sub?.centre) place = { at: sub.centre, name: sub.name, slug }; else if (home?.at) place = { at: home.at, name: W.home };
  $('#fu-stamp').textContent = fill(W.stamp, { t: dt(d.updated, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) });
  brandList(); url(); draw(); trend();
  widen();
})();
if (window.maplibregl) initMap(); else window.addEventListener('load', initMap);
