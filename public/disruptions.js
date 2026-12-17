// /disruptions/: PTV's train and tram notices, each with the stretch it covers on one map and as a station diagram.
import { T } from './i18n.js';
import { segment, diagram, status } from './lib/disrupt-view.js';
import { chipStyle } from './lib/line-colour.js';
import { icsEvent } from './lib/ics-event.js';
import { inWindow, melbAt, melb } from './lib/dz-window.js';

const zh = location.pathname.startsWith('/zh/'), L = T[zh ? 'zh-Hans' : 'en'], W = L.dz, loc = zh ? 'zh-CN' : 'en-AU';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const when = (iso) => new Date(iso).toLocaleString(loc, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Melbourne' });
const MAJOR = new Set(['stop', 'bus', 'delay', 'cancel']);
let mode = 'all', data = null, lines = {}, map = null, ready = false, sel = null;
const pick = new URLSearchParams(location.search).get('l') || '';

const chip = (k) => {
  const [mode, id] = k.split(':'), c = mode === 'train' ? lines[id]?.c : null;
  return `<span class="me-chip me-chip-${mode}"${chipStyle(c)}>${esc(mode === 'tram' ? fill(W.tram, { r: id }) : id)}</span>`;
};
// A notice can name two dozen tram routes: three badges, then "+n" (the rest in its tooltip).
const chips = (ls) => ls.slice(0, 3).map(chip).join('') + (ls.length > 3 ? `<em class="dz-more" title="${esc(ls.slice(3).map((k) => k.split(':')[1]).join(', '))}">+${ls.length - 3}</em>` : '');
// Where: "North Melbourne to Newport" on one train line; "At Glen Waverley" for one station; else the whole line.
function where(x) {
  const [line, sp] = Object.entries(x.spans)[0] || [];
  if (!sp) return W.whole;
  const st = lines[line].stations;
  return sp.a === sp.b ? fill(W.at, { a: st[sp.a][1] }) : fill(W.stretch, { a: st[sp.a][1], b: st[sp.b][1] });
}
const dia = (line, sp) => `<ol class="dz-dia" style="--lc:${esc(lines[line].c || '#334155')}" aria-label="${esc(line)}">${diagram(lines[line].stations, sp.a, sp.b)
  .map((d) => (d.gap ? `<li class="gap${d.hit ? ' hit' : ''}">${esc(fill(W.more, { n: d.gap }))}</li>` : `<li class="${d.hit ? 'hit' : ''}${d.end ? ' end' : ''}">${esc(d.name)}</li>`)).join('')}</ol>`;

const hm = (m) => new Date(2000, 0, 1, Math.floor(m / 60) % 24, m % 60).toLocaleTimeString(loc, { hour: 'numeric', minute: '2-digit' });
const day = (ymd) => new Date(`${ymd}T12:00:00`).toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' });
const melbDay = (d) => d.toLocaleDateString('en-CA', { timeZone: 'Australia/Melbourne' });
// PTV writes 11:59 pm today when it does not know the end yet.
const openEnded = (x) => x.end && new Date(x.end).toLocaleTimeString('en-GB', { timeZone: 'Australia/Melbourne', hour: '2-digit', minute: '2-digit' }) === '23:59' && melbDay(new Date(x.end)) === melbDay(new Date());
// When it starts, short: "Tonight from 7:45 pm", "From Wed 9:00 am"; '' when on now.
function startText(x) {
  const s = x.st;
  if (s.state === 'now') return '';
  if (x.hours) return fill(s.tonight ? W.tonight : W.nextNight, { t: hm(x.hours.from) });
  return x.start ? fill(W.soon, { t: new Date(x.start).toLocaleString(loc, { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Melbourne' }) }) : '';
}
// The first sentence of PTV's notice, which usually says why.
const firstLine = (x) => { const d = (x.desc || '').replace(/\s+/g, ' ').trim(); const m = d.match(/^.{20,220}?[.!?](\s|$)/); return m ? m[0].trim() : d.slice(0, 220); };

function card(x) {
  const s = x.st;
  // Works on some hours each night: say the hours and the last night, and whether it is on right now.
  const tag = s.state === 'now' ? `<b class="dz-now">${esc(W.nowTag)}</b>` : x.hours && s.tonight ? `<b class="dz-later">${esc(fill(W.tonight, { t: hm(x.hours.from) }))}</b>` : x.hours ? `<b class="dz-later">${esc(fill(W.nextNight, { t: hm(x.hours.from) }))}</b>` : esc(fill(W.soon, { t: when(x.start) }));
  // One night only: "Tonight from 19:45 · until last service · tonight only", not "each night … · tonight only".
  const toT = x.hours && (x.hours.to == null ? W.lastSvc : hm(x.hours.to)), once = s.lastNight && s.tonight && s.lastNight === melbDay(new Date());
  const tm = x.hours ? (once ? `${tag} · ${esc(x.hours.to == null ? W.untilLast : fill(W.until, { t: toT }))} · ${esc(W.onlyTonight)}`
    : `${tag} · ${esc(fill(W.nightly, { f: hm(x.hours.from), t: toT }))}${s.lastNight ? ` · ${esc(fill(W.lastNight, { d: day(s.lastNight) }))}` : ''}`)
    : s.state === 'now' ? `${tag}${x.end ? ` · ${esc(openEnded(x) ? W.tfn : fill(W.until, { t: when(x.end) }))}` : ''}` : tag;
  const spans = Object.entries(x.spans);
  const desc = x.desc && x.desc !== x.title ? `<details class="dz-ptv"><summary>${esc(W.ptv)}</summary><p lang="en">${esc(x.title)}</p><p lang="en">${esc(x.desc)}</p></details>` : `<p class="dz-ptv1" lang="en">${esc(x.title)}</p>`;
  return `<article class="dz-card k-${x.kind}${x.st?.state === 'now' ? '' : ' later'}" id="d-${esc(x.id)}"><div class="dz-chips">${chips(x.lines)}</div>
    <h3><span class="dz-kind">${esc(W.kinds[x.kind])}</span><span class="dz-where">${esc(where(x))}</span></h3>
    <p class="dz-when">${tm}</p>${spans.length && x.kind !== 'station' ? dia(...spans[0]) : x.desc ? `<p class="dz-why" lang="en">${esc(firstLine(x))}</p>` : ''}${desc}
    <p class="dz-act">${spans.length || x.lines.some((k) => lines[k.replace(/^train:/, '')]) ? `<button type="button" data-fly="${esc(x.id)}">${esc(W.show)}</button>` : ''}${s.state !== 'now' && (x.start || x.hours) ? `<button type="button" class="dz-cal" data-cal="${esc(x.id)}">${esc(W.addCal)}</button>` : ''}<a href="${esc(x.link)}" rel="noopener" target="_blank">${esc(W.open)} ↗</a></p></article>`;
}

function visible() {
  const want = $('#dz-line').value, now = new Date();
  for (const x of data.items) x.st = status(x, now);
  return data.items.filter((x) => x.st.state !== 'off').filter((x) => (!want || x.lines.includes(want)) && (mode === 'all' || x.lines.some((k) => k.startsWith(`${mode}:`))));
}
// Every train line at a glance, as TfL lists its lines: worst state first, then name. A tap filters to that line.
function statusStrip() {
  const rank = { now: 0, later: 1 }, worst = {};
  for (const x of data.items) {
    if (x.st.state === 'off' || x.kind === 'station' || (x.kind === 'other' && Object.values(x.spans).every((s) => s.a === s.b))) continue;
    for (const k of x.lines) if (!worst[k] || rank[x.st.state] < rank[worst[k].st.state]) worst[k] = x;
  }
  const keys = Object.keys(lines).map((n) => `train:${n}`).sort((a, b) => (worst[a] ? rank[worst[a].st.state] : 9) - (worst[b] ? rank[worst[b].st.state] : 9) || a.localeCompare(b));
  const bad = keys.filter((k) => worst[k]), ok = keys.filter((k) => !worst[k]);
  const tiles = bad.map((k) => {
    const x = worst[k], st = startText(x), wh = where(x);
    return `<button type="button" class="dz-st-i ${x.st.state}" data-line="${esc(k)}">${chip(k)}<span>${st ? `<b>${esc(st)}</b> · ` : ''}${esc(W.kinds[x.kind])}${wh ? `<small>${esc(wh)}</small>` : ''}</span></button>`;
  });
  const grp = (cls, h, list) => (list.length ? `<div class="dz-st-g ${cls}"><h3>${esc(h)}</h3>${list.join('')}</div>` : '');
  const okHtml = ok.map((k) => `<button type="button" class="dz-st-c" data-line="${esc(k)}">${chip(k)}</button>`).join('');
  // Same three groups TfL uses: disrupted now, planned for later, and good service (folded away on a phone).
  $('#dz-status').innerHTML = grp('now', W.grpNow, tiles.filter((h, i) => worst[bad[i]].st.state === 'now'))
    + grp('later', W.grpLater, tiles.filter((h, i) => worst[bad[i]].st.state !== 'now'))
    + (ok.length ? `<details class="dz-st-ok"${innerWidth >= 600 ? ' open' : ''}><summary class="dz-st-okl">${esc(bad.length ? fill(W.restGoodN, { n: ok.length }) : W.allGood)}</summary><div>${okHtml}</div></details>` : '');
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-line]');
  if (!b) return;
  $('#dz-line').value = b.dataset.line; $('#dz-line').dispatchEvent(new Event('change'));
  document.getElementById('dz-list').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
function draw() {
  const xs = visible(); statusStrip();
  const big = xs.filter((x) => MAJOR.has(x.kind) || x.kind === 'works' || x.kind === 'other');
  const st = xs.filter((x) => x.kind === 'station' || (x.kind === 'other' && Object.values(x.spans).every((s) => s.a === s.b)));
  const sig = (x) => `${x.lines.join()}|${JSON.stringify(x.spans)}`;
  const bigSig = new Set(big.filter((x) => MAJOR.has(x.kind)).map(sig));
  const main = big.filter((x) => !st.includes(x) && !(x.kind === 'works' && bigSig.has(sig(x))));
  const group = (h, list) => (list.length ? `<h2 class="dz-h">${esc(h)}</h2><div class="dz-cards">${list.map(card).join('')}</div>` : '');
  $('#dz-list').innerHTML = !xs.length ? `<p class="tv-box mut">${esc($('#dz-line').value ? W.noneLine : W.none)}</p>`
    : group(W.nowH, main.filter((x) => x.st.state === 'now')) + group(W.soonH, main.filter((x) => x.st.state !== 'now'))
      + (st.length ? `<details class="tv-box dz-st"><summary>${esc(fill(W.stH, { n: st.length }))}</summary><ul>${st.map((x) => `<li><span class="dz-st-l">${chips(x.lines)}</span><span class="dz-st-t"><b>${esc(where(x))}</b> <span lang="en">${esc(x.title.replace(/^Planned work:\s*/i, ''))}</span> · <a href="${esc(x.link)}" rel="noopener" target="_blank">PTV ↗</a></span></li>`).join('')}</ul></details>` : '');
  paint(xs);
  if (sel) select(xs.some((x) => x.id === sel) ? sel : null);
}

// Map: every line faint in its own colour, disrupted stretches thick red on top, affected stations as dots.
function paint(xs) {
  if (!ready) return;
  const want = $('#dz-line').value.replace(/^train:/, '');
  const base = mode === 'tram' ? [] : Object.entries(lines).filter(([n]) => !want || n === want).map(([n, l]) => ({ type: 'Feature', properties: { c: l.c || '#64748b' }, geometry: { type: 'LineString', coordinates: l.path } }));
  const hit = [], dots = [];
  for (const x of xs) {
    // A notice for the whole line (delays, a timetable change) has no stretch: draw the whole line.
    if (x.kind !== 'station' && !Object.keys(x.spans).length) for (const k of x.lines) { const l = lines[k.replace(/^train:/, '')]; if (l) hit.push({ type: 'Feature', properties: { id: x.id, on: x.st?.state === 'now' }, geometry: { type: 'LineString', coordinates: l.path } }); }
  }
  for (const x of xs) if (x.kind !== 'station' && !(x.kind === 'other' && Object.values(x.spans).every((s) => s.a === s.b))) for (const [line, sp] of Object.entries(x.spans)) {
    const l = lines[line];
    if (sp.a !== sp.b) hit.push({ type: 'Feature', properties: { id: x.id, on: x.st?.state === 'now' }, geometry: { type: 'LineString', coordinates: segment(l.path, l.stations, sp.a, sp.b) } });
    for (const i of new Set([sp.a, sp.b])) dots.push({ type: 'Feature', properties: { id: x.id, name: l.stations[i][1], on: x.st?.state === 'now' }, geometry: { type: 'Point', coordinates: [l.stations[i][3], l.stations[i][2]] } });
  }
  map.getSource('base').setData({ type: 'FeatureCollection', features: base });
  map.getSource('hit').setData({ type: 'FeatureCollection', features: hit });
  map.getSource('dots').setData({ type: 'FeatureCollection', features: dots });
  const all = (want ? base : hit.length ? hit : base).flatMap((f) => f.geometry.coordinates).concat(dots.map((d) => d.geometry.coordinates));
  if (all.length) fit(all);
}
function fit(pts, animate = false) {
  const b = pts.reduce((a, [x, y]) => [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[2], x), Math.max(a[3], y)], [180, 90, -180, -90]);
  map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 60, maxZoom: 14, duration: animate && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 600 : 0 });
}
// The picked disruption is drawn thicker on the map and its card is marked in the list.
function select(id) {
  sel = id;
  document.querySelectorAll('.dz-card.sel').forEach((c) => c.classList.remove('sel'));
  document.getElementById(`d-${id}`)?.classList.add('sel');
  if (ready) for (const l of ['sel-line', 'sel-dots']) map.setFilter(l, ['==', ['get', 'id'], id || '']);
}
function initMap() {
  const ml = window.maplibregl;
  if (!ml) return;
  map = new ml.Map({ container: 'dz-map', style: 'https://tiles.openfreemap.org/styles/positron', center: [144.96, -37.81], zoom: 10, attributionControl: { compact: true }, cooperativeGestures: innerWidth < 900 });
  map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
  map.on('load', () => {
    for (const s of ['base', 'hit', 'dots']) map.addSource(s, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'base', type: 'line', source: 'base', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': 3, 'line-opacity': 0.45 } });
    map.addLayer({ id: 'hit-halo', type: 'line', source: 'hit', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 10 } });
    map.addLayer({ id: 'hit', type: 'line', source: 'hit', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['case', ['get', 'on'], '#c0261b', '#c27a00'], 'line-width': 6, 'line-dasharray': [1.4, 0.8] } });
    map.addLayer({ id: 'dots', type: 'circle', source: 'dots', paint: { 'circle-radius': 6, 'circle-color': '#fff', 'circle-stroke-color': ['case', ['get', 'on'], '#c0261b', '#c27a00'], 'circle-stroke-width': 3 } });
    map.addLayer({ id: 'names', type: 'symbol', source: 'dots', layout: { 'text-field': ['get', 'name'], 'text-size': 12, 'text-offset': [0, 1.2], 'text-anchor': 'top', 'text-font': ['Noto Sans Regular'] }, paint: { 'text-color': '#7a160f', 'text-halo-color': '#fff', 'text-halo-width': 1.5 } });
    map.addLayer({ id: 'sel-line', type: 'line', source: 'hit', filter: ['==', ['get', 'id'], ''], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['case', ['get', 'on'], '#c0261b', '#c27a00'], 'line-width': 10 } }, 'dots');
    map.addLayer({ id: 'sel-dots', type: 'circle', source: 'dots', filter: ['==', ['get', 'id'], ''], paint: { 'circle-radius': 9, 'circle-color': '#fff', 'circle-stroke-color': ['case', ['get', 'on'], '#c0261b', '#c27a00'], 'circle-stroke-width': 4 } }, 'names');
    for (const id of ['hit', 'dots']) {
      map.on('click', id, (e) => { const k = e.features[0].properties.id; select(k); document.getElementById(`d-${k}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
      map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; }); map.on('mouseleave', id, () => { map.getCanvas().style.cursor = ''; });
    }
    document.querySelector('#dz-map .maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
    ready = true; if (data) paint(visible());
  });
}

document.addEventListener('click', (e) => {
  const m = e.target.closest('[data-dz-mode]');
  if (m) {
    mode = m.dataset.dzMode;
    document.querySelectorAll('[data-dz-mode]').forEach((x) => x.setAttribute('aria-pressed', String(x === m)));
    // The line list follows the mode, so a tram can't be picked under Trains.
    for (const o of $('#dz-line').options) o.hidden = !!o.value && mode !== 'all' && !o.value.startsWith(`${mode}:`);
    if ($('#dz-line').selectedOptions[0]?.hidden) $('#dz-line').value = '';
    draw(); return;
  }
  // A tap anywhere on a card (not its links or PTV notice) shows that disruption on the map.
  const b = e.target.closest('[data-fly]') || (!e.target.closest('a, summary, details, [data-line]') && e.target.closest('.dz-card'));
  if (!b || !ready) return;
  const id = b.dataset.fly || b.id.slice(2), x = data.items.find((i) => i.id === id);
  if (!x) return;
  const whole = !Object.keys(x.spans).length ? x.lines.map((k) => lines[k.replace(/^train:/, '')]?.path).filter(Boolean).flat() : [];
  const pts = whole.length ? whole : Object.entries(x.spans).filter(([line]) => lines[line])
    .flatMap(([line, sp]) => (sp.a === sp.b ? [[lines[line].stations[sp.a][3], lines[line].stations[sp.a][2]]] : segment(lines[line].path, lines[line].stations, sp.a, sp.b)));
  select(id);
  if (b.closest('#dz-am')) document.getElementById(`d-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  if (pts.length) fit(pts, true);
  // On a phone the map sits above the list; on a wide screen it stays in view beside it.
  if (innerWidth < 900) $('#dz-map').scrollIntoView({ behavior: 'smooth', block: 'center' });
});
$('#dz-line').addEventListener('change', () => { const v = $('#dz-line').value; history.replaceState(null, '', v ? `?l=${encodeURIComponent(v)}` : location.pathname); draw(); });

(async () => {
  const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [d, l] = await Promise.all([get('/disruptions-vic.json'), get('/lines-vic.json')]);
  if (!d?.items || !l?.lines) { $('#dz-list').innerHTML = `<p class="tv-box mut">${esc(W.fail)}</p>`; return; }
  data = d; lines = l.lines;
  const keys = [...new Set([...Object.keys(lines).map((n) => `train:${n}`), ...d.items.flatMap((x) => x.lines)])]
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  $('#dz-line').innerHTML += keys.map((k) => { const [m, id] = k.split(':'); return `<option value="${esc(k)}">${esc(m === 'tram' ? fill(W.tram, { r: id }) : id)}</option>`; }).join('');
  if (keys.includes(pick)) $('#dz-line').value = pick;
  $('#dz-stamp').textContent = fill(W.stamp, { t: new Date(d.updated).toLocaleString(loc, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Melbourne' }) });
  amFill();
  histFill(d.hours?.d30);
  // The 15-minute timer can miss runs; say so rather than show old notices as current.
  if (Date.now() - new Date(d.updated) > 45 * 60e3) $('#dz-stamp').insertAdjacentHTML('beforeend', ` <b class="dz-stale">${esc(W.stale)}</b>`);
  draw();
})();
// Tomorrow's morning peak (7 to 9:30 am), the trip people plan the night before: which lines have a notice then.
const AM = [7 * 60, 9 * 60 + 30];
function amFill() {
  const day1 = melb(Date.now() + 864e5), from = melbAt(day1, AM[0]), to = melbAt(day1, AM[1]);
  const hit = inWindow(data.items.filter((x) => x.kind !== 'station'), from, to);
  $('#dz-am-h').textContent = fill(W.amH, { d: day(day1) });
  $('#dz-am-list').innerHTML = hit.length ? hit.map((x) => `<li><button type="button" data-fly="${esc(x.id)}">${chips(x.lines)}<span><b>${esc(W.kinds[x.kind])}</b> ${esc(where(x))}</span></button></li>`).join('')
    : `<li class="dz-am-ok">${esc(W.amNone)}</li>`;
  $('#dz-am').hidden = false;
}
// Hours in the last 30 days each train line had no trains or buses instead, from our own record of PTV's
// notices (the feed keeps no past). Lines with none are summed in one line, not listed.
function histFill(h) {
  if (!h?.lines) return;
  const span = (Date.parse(h.to) - Date.parse(h.from)) / 864e5;
  const rows = Object.keys(lines).map((n) => [`train:${n}`, h.lines[`train:${n}`]]).filter((r) => r[1]?.h).sort((a, b) => b[1].h - a[1].h);
  const none = Object.keys(lines).length - rows.length, max = rows[0]?.[1].h || 1;
  const hrs = (v) => (v < 1 ? fill(W.histMin, { n: Math.round(v * 60) }) : fill(W.histH1, { n: v >= 10 ? Math.round(v) : v }));
  $('#dz-hist-note').textContent = fill(span < 29.5 ? W.histSince : W.hist30, { d: day(h.from.slice(0, 10)) });
  $('#dz-hist-list').innerHTML = rows.map(([k, v]) => `<li>${chip(k)}<span class="dz-hist-bar" style="--w:${Math.round((v.h / max) * 100)}%"></span><b>${esc(hrs(v.h))}</b><small>${esc(fill(v.n === 1 ? W.histN1 : W.histNN, { n: v.n }))}</small></li>`).join('')
    + (none ? `<li class="dz-hist-none">${esc(rows.length ? fill(W.histNone, { n: none }) : W.histAll)}</li>` : '');
  $('#dz-hist').hidden = false;
}
// Planned works into the phone calendar: nightly works repeat each night until the last one.
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-cal]'); if (!b) return;
  const x = data.items.find((i) => i.id === b.dataset.cal); if (!x) return;
  const s = x.st, first = x.hours ? (s.tonight ? melbDay(new Date()) : melbDay(new Date(x.start || Date.now()))) : undefined;
  const ics = icsEvent(x, { title: `${W.kinds[x.kind]}: ${x.lines.map((k) => k.split(':')[1]).join(', ')} · ${where(x)}`, desc: x.title, url: x.link, firstNight: first, lastNight: s.lastNight });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })), download: `ptv-${x.id}.ics` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
if (window.maplibregl) initMap(); else window.addEventListener('load', initMap);
