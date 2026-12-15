// /ontime/: every line's on-time figures from punctuality-lines-vic.json, as a table you can filter, search and
// sort. The method is static HTML on the page; this only draws the numbers.
import { T } from './i18n.js';
import { table, grade } from './lib/ontime.js';
import { chipStyle } from './lib/line-colour.js';

const zh = location.pathname.startsWith('/zh/'), L = T[zh ? 'zh-Hans' : 'en'], W = L.ot;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const num = (n) => n.toLocaleString(zh ? 'zh-CN' : 'en-AU');
const dateOf = (ymd) => new Date(`${ymd}T12:00:00`).toLocaleDateString(zh ? 'zh-CN' : 'en-AU', { day: 'numeric', month: 'short' });
const monthOf = (ym) => new Date(`${ym}-15T12:00:00`).toLocaleDateString(zh ? 'zh-CN' : 'en-AU', { month: 'short', year: 'numeric' });

// A line can be opened straight from My place: /ontime/?l=train:Upfield
const want = new URLSearchParams(location.search).get('l') || '';
let week = '';
let mode = /^(train|tram|bus):/.test(want) ? want.split(':')[0] : 'train', data = null, colours = {};

const pct = (on) => (on == null ? `<span class="mut">${esc(W.na)}</span>` : `<span class="ot-p ${grade(on)}">${on}%</span>`);
const p90 = (v) => (v === undefined ? esc(W.na) : v === null ? esc(W.over20) : esc(fill(W.within, { n: v })));
const label = (r) => fill(W[r.mode], { l: r.id, r: r.id });

function draw() {
  if (!data) return;
  const t = table(data.lines, mode, $('#ot-q').value, $('#ot-sort').value);
  const head = `<tr><th scope="col">${esc(W.colLine)}</th><th scope="col">${esc(W.colOn)}</th><th scope="col" class="ot-x">${esc(W.colAm)}</th><th scope="col" class="ot-x">${esc(W.colPm)}</th><th scope="col" class="ot-x">${esc(W.colWe)}</th><th scope="col">${esc(W.colP90)}</th><th scope="col" class="ot-x">${esc(W.colN)}</th></tr>`;
  const rows = t.rows.map((r) => {
    const months = Object.entries(r.months || {}).sort();
    return `<tr id="l-${esc(r.key)}"${r.key === want ? ' class="ot-want"' : ''}><th scope="row"><span class="me-chip me-chip-${r.mode}"${chipStyle(colours[r.key])}>${esc(r.id)}</span>${r.mode === 'train' ? '' : `<span class="ot-name">${esc(label(r))}</span>`}`
      + (months.length > 1 ? `<details class="ot-mo"><summary>${esc(W.months)}</summary>${months.map(([m, on]) => `<span>${esc(monthOf(m))} ${pct(on)}</span>`).join('')}</details>` : '')
      + `</th><td>${pct(r.on)}${r.cancel ? `<small class="mut">${esc(fill(W.cancelled, { p: r.cancel }))}</small>` : ''}</td><td class="ot-x">${pct(r.bands?.am?.on)}</td><td class="ot-x">${pct(r.bands?.pm?.on)}</td><td class="ot-x">${pct(r.bands?.we?.on)}</td><td>${p90(r.p90)}</td><td class="ot-x">${esc(num(r.n))}</td></tr>`;
  }).join('');
  $('#ot-table').innerHTML = (t.rows.length ? `<div class="ot-wrap"><table class="ot-t"><thead>${head}</thead><tbody>${rows}</tbody></table></div>` : `<p class="ot-empty">${esc(t.waiting && !$('#ot-q').value ? fill(W.allWait, { d: week }) : W.none)}</p>`)
    + (t.waiting && t.rows.length ? `<p class="mut ot-wait">${esc(fill(W.collecting, { n: t.waiting }))}</p>` : '');
  document.getElementById(`l-${want}`)?.scrollIntoView({ block: 'center' });
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-ot-mode]');
  if (!b) return;
  mode = b.dataset.otMode;
  document.querySelectorAll('[data-ot-mode]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  draw();
});
$('#ot-q').addEventListener('input', draw);
$('#ot-sort').addEventListener('change', draw);
document.querySelectorAll('[data-ot-mode]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.otMode === mode)));

(async () => {
  const [d, tp] = await Promise.all([fetch('/punctuality-lines-vic.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch('/transport-vic.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)]);
  if (!d?.lines) { $('#ot-table').innerHTML = `<p class="mut">${esc(W.fail)}</p>`; return; }
  data = d;
  // Line colours from the timetable: train lines by name, trams and buses by number.
  for (const [k, v] of Object.entries(tp?.routes || {})) { const key = k.split('|')[0]; if (v[0]?.c && !colours[key]) colours[key] = v[0].c; }
  const n = Object.values(d.lines).reduce((a, x) => a + x.n, 0);
  const at = new Date(d.updated).toLocaleString(zh ? 'zh-CN' : 'en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Melbourne' });
  const full = d.since ? new Date(new Date(`${d.since}T12:00:00`).getTime() + 27 * 864e5).toISOString().slice(0, 10) : '';
  const dd = d.days || 0;
  $('#ot-stamp').innerHTML = esc(fill(W.stamp, { t: at, d: dd === 1 ? W.day1 : fill(W.dayN, { n: dd }), n: num(n) })) + (dd < 28 && d.since ? `<br>${esc(fill(W.early, { d: dateOf(d.since), f: dateOf(full) }))}` : '');
  week = d.since ? dateOf(new Date(new Date(`${d.since}T12:00:00`).getTime() + 7 * 864e5).toISOString().slice(0, 10)) : '';
  draw();
})();
