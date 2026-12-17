// /compare/: pick up to five suburbs; the table lines up the same figures as their pages (public/lib/compare.js).
// The chosen suburbs live in the address (?s=brunswick,coburg), so a comparison can be shared or bookmarked.
import { T } from './i18n.js';
import { shareRows, GROUPS, MAX, BIG_KM2, best, worst, differs, standouts, idsFromQuery, areaKm2, markable } from './lib/compare.js';
import { searchSuburbs } from './lib/suburb-search.js';
import { startMosaic, redrawMosaic } from './lib/mosaic.js';
import { startPreview } from './lib/preview.js';
import { BAND } from './suburb/render.js';
import { liveNear } from './lib/live-near.js';
import { pickPlace } from './lib/place-pick.js';
import { nearestCell, decode } from './lib/commute-at.js';

const zh = location.pathname.startsWith('/zh/'), lang = zh ? 'zh-Hans' : 'en', W = T[lang].cpg, base = zh ? '/zh' : '';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n, d = 0) => (+n).toLocaleString('en-AU', { maximumFractionDigits: d });

// Your suburbs: kept in the browser, so this page doubles as a list of the suburbs you are weighing up.
const SAVE = 'cpg-ids';
let ids = idsFromQuery(location.search), index = [], diffOnly = false, feeds = null;
if (!ids.length) { try { ids = idsFromQuery(`?s=${localStorage.getItem(SAVE) || ''}`); } catch { /* private mode */ } }
// Destination for the commute row, shared with the suburb pages' commute check.
// 'at' means a place of the reader's own (an address or a map spot), kept as cm-at like the commute map.
const P = T[lang].pp;
let spot = (() => { try { return JSON.parse(localStorage.getItem('cm-at')); } catch { return null; } })(), custom = null;
let dest = (() => { try { return localStorage.getItem('cm-dest') || (spot?.at ? 'at' : 'cbd'); } catch { return 'cbd'; } })();
let grid = null;
async function loadSpot() {
  grid ??= await fetch('/commute-at/index.json').then((r) => r.json()).catch(() => null);
  const c = grid && nearestCell(grid.cells, spot.at, 0.9);
  custom = c ? decode(await fetch(`/commute-at/${c.i}.json`).then((r) => r.json()), grid) : new Map();
}
let cxData = null;
const opt = () => (dest === 'at' ? { dest, custom: custom || new Map(), cx: cxData } : { dest, cx: cxData });
// One colour per suburb, the same on its chip, card, column and bars.
const HUE = ['#0f766e', '#c2410c', '#6d28d9', '#1d4ed8', '#a16207'];
const recs = new Map();

function fmt(v, unit) {
  if (v == null) return '–';
  const U = W.u;
  switch (unit) {
    case 'per1000': return num(v, 1);
    case 'pctOf': case 'pct': return `${num(v, 1)}%`;
    case 'change': return `${v > 0 ? '+' : ''}${num(v, 1)}%`;
    case 'inout': return v === 'in' ? U.in : v === 'out' ? U.out : '–';
    case 'weekly': return `$${num(v)}<small>${U.weekly}</small>`;
    case 'money': return v >= 1e6 ? `$${num(v / 1e6, 2)}M` : `$${num(v / 1e3)}k`;
    case 'min': return U.min.replace('{n}', num(v));
    case 'km': return U.km.replace('{n}', num(v, 1));
    case 'decile': return U.decile.replace('{n}', v);
    case 'text': return esc(v);
    case 'km2': return `${num(v, 1)} km²`;
    case 'dollars': return `$${num(v)}`;
    case 'kg': return `${num(v)}<small> kg</small>`;
    case 'pm': return `${num(v, 1)}<small> µg/m³</small>`;
    case 'hm': return U.hm.replace('{h}', Math.floor(v / 60)).replace('{m}', Math.round(v % 60));
    default: return num(v, 1);
  }
}

function setUrl() {
  const u = new URL(location.href);
  if (ids.length) u.search = '?s=' + ids.join(','); else u.search = '';
  try { localStorage.setItem(SAVE, ids.join(',')); } catch { /* private mode */ }
  history.replaceState(null, '', u);
}

function chips() {
  const name = (id) => recs.get(id)?.name || index.find((r) => r[0] === `vic/${id}`)?.[1] || id;
  $('#cpg-chips').innerHTML = ids.map((id) => `<span class="cpg-chip"><a href="${base}/vic/${id}/">${esc(name(id))}</a><button type="button" data-del="${id}" aria-label="${esc(W.remove.replace('{name}', name(id)))}">✕</button></span>`).join('');
  $('#cpg-q').disabled = ids.length >= MAX;
  $('#cpg-msg').textContent = ids.length >= MAX ? W.full : '';
}

function destPicker(list) {
  const to = list.find((r) => r.commute?.to)?.commute.to || [];
  return `${esc(W.r.toDest)} <select class="cpg-dest" data-dest aria-label="${esc(W.r.toDest)}">${to.map((x) => `<option value="${esc(x.id)}"${x.id === dest ? ' selected' : ''}>${esc(lang === 'zh-Hans' ? x.zh : x.en)}</option>`).join('')}`
    + `${spot?.at ? `<option value="at"${dest === 'at' ? ' selected' : ''}>${esc(spot.name || P.spot)}</option>` : ''}<option value="pick">${esc(P.other)}</option></select>`
    + `${dest === 'at' && custom && !custom.size ? `<small class="cpg-c">${esc(P.outside)}</small>` : ''}`;
}
const destLabel = (list) => (dest === 'at' ? spot?.name || P.spot : (list[0].commute?.to?.find((x) => x.id === dest) || {})[lang === 'zh-Hans' ? 'zh' : 'en'] || '');
document.addEventListener('change', async (e) => {
  if (!e.target.matches('[data-dest]')) return;
  let v = e.target.value;
  if (v === 'pick') {
    const got = await pickPlace(P, { lang: zh ? 'zh' : 'en', start: spot?.at });
    if (!got) { table(); return; }
    spot = got; v = 'at';
  }
  dest = v;
  if (v === 'at') await loadSpot();
  try { if (v === 'at') { localStorage.setItem('cm-at', JSON.stringify(spot)); localStorage.removeItem('cm-dest'); } else localStorage.setItem('cm-dest', v); } catch { /* private mode */ }
  table(); $('[data-dest]')?.focus();
});

// One line per card: what the live feeds report within 5 km right now.
function live(r) {
  if (!feeds || !r.centre) return '';
  const items = liveNear(feeds, r.centre, { r: 5, n: 20 });
  return `<p class="cpg-live${items.length ? ' on' : ''}">${esc(items.length ? W.liveN.replace('{n}', items.length) : W.live0)}${items[0] ? `<small>${esc(items[0].title)}</small>` : ''}</p>`;
}

function cards(list) {
  const so = standouts(list, 3, opt());
  const item = (x, set, cls) => `<li class="${cls}">${esc(W[set][x.k])}</li>`;
  const vic = (r) => { const c = r.answers?.crime; return c?.percentile == null ? '' : `<p class="cpg-vic"><i style="background:${BAND[c.band] || '#888'}"></i>${esc(W.vicLine.replace('{n}', Math.round(c.percentile)))}</p>`; };
  return `<div class="cpg-cards">${list.map((r, i) => `<article class="cpg-card" style="--c:${HUE[i]}">
    <h2><a href="${base}/vic/${r.id.split('/')[1]}/">${esc(r.name)}</a><small>${esc(r.postcode || '')}</small></h2>${vic(r)}${live(r)}
    ${so[i].wins.length ? `<h3>${esc(W.standH)}</h3><ul>${so[i].wins.map((x) => item(x, 'hi', 'up')).join('')}</ul>` : ''}
    ${so[i].flags.length ? `<h3>${esc(W.watchH)}</h3><ul>${so[i].flags.map((x) => item(x, 'lo', 'down')).join('')}</ul>` : ''}
    ${!so[i].wins.length && !so[i].flags.length ? `<p class="mut fine">${esc(W.noStand)}</p>` : ''}</article>`).join('')}</div>`;
}

function table() {
  const list = ids.map((id) => recs.get(id)).filter(Boolean);
  if (list.length < 2) {
    // An empty page gives no idea what a comparison looks like: offer a few common pairs to start from.
    const tries = list.length < ids.length ? '' : `<p class="cpg-try"><span>${esc(W.tryH)}</span>${TRY.map((p) => `<button type="button" data-pair="${p.join(',')}">${esc(p.map((x) => index.find((r) => r[0] === `vic/${x}`)?.[1] || x).join(' · '))}</button>`).join('')}</p>`;
    $('#cpg-out').innerHTML = `<p class="mut">${esc(list.length < ids.length ? W.loading : W.empty)}</p>${tries}`; return;
  }
  const head = `<tr><th scope="col"></th>${list.map((r, i) => `<th scope="col" style="--c:${HUE[i]}"><a href="${base}/vic/${r.id.split('/')[1]}/">${esc(r.name)}</a><small>${esc(r.postcode || '')}</small></th>`).join('')}</tr>`;
  const body = GROUPS.map(([g, rows]) => {
    const lines = rows.map((row) => {
      const vals = list.map((r) => row.get(r, opt()));
      if (vals.every((v) => v == null) || (diffOnly && !differs(vals))) return '';
      const mk = markable(list, row, opt()), top = best(mk, row.better), low = worst(mk, row.better);
      const rough = (i) => row.centre && areaKm2(list[i].outline) > BIG_KM2;
      const nums = vals.filter((v) => typeof v === 'number'), max = Math.max(...nums.map(Math.abs), 0);
      const bar = (v, i) => (typeof v === 'number' && max > 0 && row.unit !== 'change' && row.unit !== 'decile' ? `<i class="cpg-bar" style="--w:${Math.max(3, Math.abs(v) / max * 100).toFixed(1)}%;--c:${HUE[i]}"></i>` : '');
      return `<tr><th scope="row">${row.k === 'toDest' ? destPicker(list) : esc(W.r[row.k])}${row.centre ? `<small class="cpg-c">${esc(W.fromCentre)}</small>` : ''}</th>${vals.map((v, i) => {
        const cls = top.includes(i) ? 'is-best' : low.includes(i) ? 'is-worst' : '';
        const mark = top.includes(i) ? `<span class="cpg-tick" title="${esc(W.best)}" aria-label="${esc(W.best)}">✓</span>` : low.includes(i) ? `<span class="cpg-warn" title="${esc(W.worstL)}" aria-label="${esc(W.worstL)}">!</span>` : '';
        return `<td${cls ? ` class="${cls}"` : ''}><span class="cpg-v${row.unit === 'text' ? ' txt' : ''}">${rough(i) && v != null ? `<span class="cpg-rough" title="${esc(W.roughT)}">~</span>` : ''}${fmt(v, row.unit)}${mark}</span>${bar(v, i)}</td>`;
      }).join('')}</tr>`;
    }).join('');
    return lines ? `<tr class="cpg-g"><th colspan="${list.length + 1}" scope="rowgroup">${esc(W.g[g])}</th></tr>${lines}` : '';
  }).join('');
  $('#cpg-out').innerHTML = cards(list)
    + `<label class="cpg-diff"><input type="checkbox" data-diff${diffOnly ? ' checked' : ''}> ${esc(W.diffOnly)}</label>`
    + `<div class="cpg-scroll"><table class="cpg-t" style="--n:${list.length}"><thead>${head}</thead><tbody>${body}</tbody></table></div>`
    + `<p class="cpg-act"><button type="button" class="cpg-copy" data-copy>${esc(W.share)}</button></p><p class="src">${esc(W.bestNote)} ${esc(W.bars)} ${esc(W.roughNote.replace('{n}', BIG_KM2))}</p>`
    + `<button type="button" class="cpg-img" data-img>${esc(W.img)}</button>`;
  backdrop(list);
}

// Background: the same mosaic as the detail pages in the site's own teal (a crime colour would read as a verdict
// on one suburb), reseeded for each set of suburbs so every comparison gets its own pattern.
let lastBg = '';
function backdrop(list) {
  const key = list.map((r) => r.id).join(',');
  if (key === lastBg) return; lastBg = key;
  document.body.dataset.bgSeed = '/compare/' + key;
  startMosaic('#1f6f68', Math.min(.8, .3 + list.length * .1));
}

// Share image: a portrait card of the main rows with the site's name and link, for chat apps. Drawn on a canvas
// in the browser; nothing is uploaded. Phones get the share sheet, computers a download.
const plain = (h) => h.replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (_, c) => String.fromCharCode(c));
async function shareImage() {
  const list = ids.map((id) => recs.get(id)).filter(Boolean); if (list.length < 2) return;
  const rows = shareRows(list, opt()), n = list.length, Wd = 1080, colL = 300, pad = 48;
  const colW = (Wd - pad * 2 - colL) / n, rowH = 104, H = 300 + rows.length * rowH + 150;
  const cv = document.createElement('canvas'); cv.width = Wd; cv.height = H;
  const g = cv.getContext('2d'), F = '"Figtree", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  const grd = g.createLinearGradient(0, 0, Wd, H); grd.addColorStop(0, '#0f5c55'); grd.addColorStop(1, '#1f6f68');
  g.fillStyle = grd; g.fillRect(0, 0, Wd, H);
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(28, 200, Wd - 56, H - 200 - 110, 28); g.fill();
  g.fillStyle = '#fff'; g.font = `700 54px ${F}`; g.fillText(W.h1, pad, 96);
  g.font = `500 28px ${F}`; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText(list.map((r) => r.name).join(' · ').slice(0, 70), pad, 146);
  list.forEach((r, i) => {
    const x = pad + colL + i * colW; g.fillStyle = HUE[i]; g.fillRect(x, 236, colW - 16, 6);
    g.font = `700 ${n > 3 ? 24 : 30}px ${F}`; g.fillText(r.name.length > 14 ? r.name.slice(0, 13) + '…' : r.name, x, 282);
  });
  rows.forEach((row, j) => {
    const y = 300 + j * rowH;
    if (j % 2 === 0) { g.fillStyle = '#f3f6f6'; g.fillRect(40, y + 8, Wd - 80, rowH - 8); }
    g.fillStyle = '#4a5468'; g.font = `500 24px ${F}`;
    const label = row.k === 'toDest' ? `${W.r.toDest} ${destLabel(list)}` : W.r[row.k];
    wrap(g, label, pad + 8, y + 48, colL - 24, 28);
    row.vals.forEach((v, i) => {
      const x = pad + colL + i * colW, top = row.best.includes(i);
      g.fillStyle = top ? '#1d6b47' : '#16302c'; g.font = `${top ? 800 : 600} ${n > 3 ? 28 : 34}px ${F}`;
      g.fillText(plain(fmt(v, row.unit)) + (top ? ' ✓' : ''), x, y + 64);
    });
  });
  g.fillStyle = '#fff'; g.font = `700 30px ${F}`; g.fillText(T[lang].title, pad, H - 64);
  g.font = `500 24px ${F}`; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText(`safemapaustralia.github.io${base}/compare/?s=${ids.join(',')}`.slice(0, 80), pad, H - 28);
  const blob = await new Promise((ok) => cv.toBlob(ok, 'image/png'));
  const file = new File([blob], `compare-${ids.join('-')}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: W.h1 }); return; } catch { /* cancelled */ } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function wrap(g, text, x, y, w, lh) {
  let line = '', yy = y;
  for (const ch of text.split(/(?<=\s)|(?=[\u4e00-\u9fff])/)) { if (g.measureText(line + ch).width > w && line) { g.fillText(line.trim(), x, yy); line = ch; yy += lh; } else line += ch; }
  g.fillText(line.trim(), x, yy);
}

// Common choices people weigh against each other: inner city, the east, the west, regional.
const TRY = [['box-hill', 'glen-waverley'], ['footscray', 'brunswick'], ['point-cook', 'werribee'], ['geelong', 'ballarat-central']];
async function load(id) {
  if (recs.has(id)) return;
  try { const r = await fetch(`/suburbs/vic/${id}.json`); if (r.ok) recs.set(id, await r.json()); else ids = ids.filter((x) => x !== id); } catch { /* offline */ }
}
async function refresh() {
  setUrl(); chips(); table();
  await Promise.all(ids.map(load));
  setUrl(); chips(); table(); suggest();
}

// Suggestions: search hits while typing; otherwise the first suburb's neighbours.
function suggest() {
  const q = $('#cpg-q').value.trim(), box = $('#cpg-sug');
  if (ids.length >= MAX) { box.innerHTML = ''; return; }
  let rows;
  if (q) rows = searchSuburbs(index.filter((r) => !ids.includes(r[0].split('/')[1])), q, 8).map((h) => [h.id.split('/')[1], h.name, h.postcode]);
  else rows = (recs.get(ids[0])?.neighbours || []).map((n) => [n.id.split('/')[1], n.name, '']).filter(([id]) => !ids.includes(id)).slice(0, 6);
  const head = !q && rows.length ? `<li class="cpg-sh" role="presentation">${esc(W.near)}</li>` : '';
  box.innerHTML = head + (rows.map(([id, name, pc]) => `<li role="option"><button type="button" data-add="${id}">${esc(name)}${pc ? `<small>${esc(pc)}</small>` : ''}</button></li>`).join('') || (q ? `<li class="cpg-none">${esc(W.none)}</li>` : ''));
}

document.addEventListener('click', (e) => {
  const pair = e.target.closest('[data-pair]');
  if (pair) { ids = pair.dataset.pair.split(','); refresh(); return; }
  const add = e.target.closest('[data-add]');
  if (add && ids.length < MAX && !ids.includes(add.dataset.add)) { ids = [...ids, add.dataset.add]; $('#cpg-q').value = ''; refresh(); $('#cpg-q').focus(); return; }
  const del = e.target.closest('[data-del]');
  if (del) { ids = ids.filter((x) => x !== del.dataset.del); refresh(); return; }
  if (e.target.matches('[data-diff]')) { diffOnly = e.target.checked; table(); $('[data-diff]')?.focus(); return; }
  if (e.target.closest('[data-img]')) { shareImage(); return; }
  const cp = e.target.closest('[data-copy]');
  if (cp) navigator.clipboard?.writeText(location.href).then(() => { cp.textContent = W.copied; setTimeout(() => { cp.textContent = W.share; }, 2000); }).catch(() => {});
});
$('#cpg-q').addEventListener('input', suggest);
$('#cpg-q').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#cpg-sug [data-add]')?.click(); } });

startPreview(redrawMosaic);
startMosaic();
fetch('/suburbs/vic/index.json').then((r) => r.json()).then((d) => { index = d.suburbs || []; chips(); suggest(); if (ids.length < 2) table(); }).catch(() => {});
refresh();
const getJ = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
if (dest === 'at' && spot?.at) loadSpot().then(table); else if (dest === 'at') dest = 'cbd';
Promise.all([getJ('/rents-lga-vic.json'), getJ('/waste-vic.json'), getJ('/pokies-vic.json')]).then(([rents, waste, pokies]) => { cxData = { rents, waste, pokies }; table(); });
Promise.all([getJ('/news.json'), getJ('/roads.json'), getJ('/incidents.json')]).then(([news, roads, incidents]) => { feeds = { news, roads, incidents }; table(); });
