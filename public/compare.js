// /compare/: pick up to five suburbs; the table lines up the same figures as their pages (public/lib/compare.js).
// The chosen suburbs live in the address (?s=brunswick,coburg), so a comparison can be shared or bookmarked.
import { T } from './i18n.js';
import { GROUPS, MAX, BIG_KM2, best, worst, differs, standouts, idsFromQuery, areaKm2, markable } from './lib/compare.js';
import { searchSuburbs } from './lib/suburb-search.js';
import { startMosaic, redrawMosaic } from './lib/mosaic.js';
import { startPreview } from './lib/preview.js';
import { BAND } from './suburb/render.js';

const zh = location.pathname.startsWith('/zh/'), lang = zh ? 'zh-Hans' : 'en', W = T[lang].cpg, base = zh ? '/zh' : '';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n, d = 0) => (+n).toLocaleString('en-AU', { maximumFractionDigits: d });

let ids = idsFromQuery(location.search), index = [], diffOnly = false;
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
    case 'pm': return `${num(v, 1)}<small> µg/m³</small>`;
    case 'hm': return U.hm.replace('{h}', Math.floor(v / 60)).replace('{m}', Math.round(v % 60));
    default: return num(v, 1);
  }
}

function setUrl() {
  const u = new URL(location.href);
  if (ids.length) u.search = '?s=' + ids.join(','); else u.search = '';
  history.replaceState(null, '', u);
}

function chips() {
  const name = (id) => recs.get(id)?.name || index.find((r) => r[0] === `vic/${id}`)?.[1] || id;
  $('#cpg-chips').innerHTML = ids.map((id) => `<span class="cpg-chip"><a href="${base}/vic/${id}/">${esc(name(id))}</a><button type="button" data-del="${id}" aria-label="${esc(W.remove.replace('{name}', name(id)))}">✕</button></span>`).join('');
  $('#cpg-q').disabled = ids.length >= MAX;
  $('#cpg-msg').textContent = ids.length >= MAX ? W.full : '';
}

function cards(list) {
  const so = standouts(list);
  const item = (x, set, cls) => `<li class="${cls}">${esc(W[set][x.k])}</li>`;
  const vic = (r) => { const c = r.answers?.crime; return c?.percentile == null ? '' : `<p class="cpg-vic"><i style="background:${BAND[c.band] || '#888'}"></i>${esc(W.vicLine.replace('{n}', Math.round(c.percentile)))}</p>`; };
  return `<div class="cpg-cards">${list.map((r, i) => `<article class="cpg-card" style="--c:${HUE[i]}">
    <h2><a href="${base}/vic/${r.id.split('/')[1]}/">${esc(r.name)}</a><small>${esc(r.postcode || '')}</small></h2>${vic(r)}
    ${so[i].wins.length ? `<h3>${esc(W.standH)}</h3><ul>${so[i].wins.map((x) => item(x, 'hi', 'up')).join('')}</ul>` : ''}
    ${so[i].flags.length ? `<h3>${esc(W.watchH)}</h3><ul>${so[i].flags.map((x) => item(x, 'lo', 'down')).join('')}</ul>` : ''}
    ${!so[i].wins.length && !so[i].flags.length ? `<p class="mut fine">${esc(W.noStand)}</p>` : ''}</article>`).join('')}</div>`;
}

function table() {
  const list = ids.map((id) => recs.get(id)).filter(Boolean);
  if (list.length < 2) { $('#cpg-out').innerHTML = `<p class="mut">${esc(list.length < ids.length ? W.loading : W.empty)}</p>`; return; }
  const head = `<tr><th scope="col"></th>${list.map((r, i) => `<th scope="col" style="--c:${HUE[i]}"><a href="${base}/vic/${r.id.split('/')[1]}/">${esc(r.name)}</a><small>${esc(r.postcode || '')}</small></th>`).join('')}</tr>`;
  const body = GROUPS.map(([g, rows]) => {
    const lines = rows.map((row) => {
      const vals = list.map((r) => row.get(r));
      if (vals.every((v) => v == null) || (diffOnly && !differs(vals))) return '';
      const mk = markable(list, row), top = best(mk, row.better), low = worst(mk, row.better);
      const rough = (i) => row.centre && areaKm2(list[i].outline) > BIG_KM2;
      const nums = vals.filter((v) => typeof v === 'number'), max = Math.max(...nums.map(Math.abs), 0);
      const bar = (v, i) => (typeof v === 'number' && max > 0 && row.unit !== 'change' && row.unit !== 'decile' ? `<i class="cpg-bar" style="--w:${Math.max(3, Math.abs(v) / max * 100).toFixed(1)}%;--c:${HUE[i]}"></i>` : '');
      return `<tr><th scope="row">${esc(W.r[row.k])}${row.centre ? `<small class="cpg-c">${esc(W.fromCentre)}</small>` : ''}</th>${vals.map((v, i) => {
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
    + `<p class="mut fine">${esc(W.bestNote)} ${esc(W.bars)} ${esc(W.roughNote.replace('{n}', BIG_KM2))} <button type="button" class="cpg-copy" data-copy>${esc(W.share)}</button></p>`;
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
  const add = e.target.closest('[data-add]');
  if (add && ids.length < MAX && !ids.includes(add.dataset.add)) { ids = [...ids, add.dataset.add]; $('#cpg-q').value = ''; refresh(); $('#cpg-q').focus(); return; }
  const del = e.target.closest('[data-del]');
  if (del) { ids = ids.filter((x) => x !== del.dataset.del); refresh(); return; }
  if (e.target.matches('[data-diff]')) { diffOnly = e.target.checked; table(); $('[data-diff]')?.focus(); return; }
  const cp = e.target.closest('[data-copy]');
  if (cp) navigator.clipboard?.writeText(location.href).then(() => { cp.textContent = W.copied; setTimeout(() => { cp.textContent = W.share; }, 2000); }).catch(() => {});
});
$('#cpg-q').addEventListener('input', suggest);
$('#cpg-q').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#cpg-sug [data-add]')?.click(); } });

startPreview(redrawMosaic);
startMosaic();
fetch('/suburbs/vic/index.json').then((r) => r.json()).then((d) => { index = d.suburbs || []; chips(); suggest(); }).catch(() => {});
refresh();
