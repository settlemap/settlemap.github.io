// Council pages: the bin day lookup for councils that publish one per address (City of Ballarat). The address is
// sent straight to the council's own open data API; nothing passes through or is kept by this site.
import { T } from './i18n.js';
import { mountBinLookup } from './lib/bin-lookup.js';

const zh = location.pathname.startsWith('/zh/'), W = T[zh ? 'zh-Hans' : 'en'].co, loc = zh ? 'zh-CN' : 'en-AU';
mountBinLookup(document.querySelector('[data-bin-ballarat]'), W, loc);

// Suburb table: filter by name, sort by any column, and show the first rows until asked for all.
const tbl = document.querySelector('.co-sub');
if (tbl) {
  const body = tbl.tBodies[0], rows = [...body.rows], q = document.querySelector('#co-q'), count = document.querySelector('[data-count]');
  const more = document.querySelector('[data-show-all]'), cap = Number(tbl.dataset.more) || 0;
  let all = !cap;
  const val = (r, i) => r.dataset.v.split('|')[i];
  const draw = () => {
    const term = q.value.trim().toLowerCase(), hits = rows.filter((r) => val(r, 0).toLowerCase().includes(term));
    const show = new Set(term || all ? hits : hits.slice(0, cap));
    for (const r of rows) r.hidden = !show.has(r);
    count.textContent = term ? W.found.replace('{n}', hits.length).replace('{t}', rows.length) : '';
    if (more) more.hidden = !!term || all;
  };
  q.addEventListener('input', draw);
  more?.addEventListener('click', () => { all = true; draw(); });
  tbl.tHead.addEventListener('click', (e) => {
    const b = e.target.closest('[data-sort]'); if (!b) return;
    const i = Number(b.dataset.sort), th = b.parentElement, dir = th.getAttribute('aria-sort') === 'ascending' ? -1 : 1;
    for (const h of tbl.tHead.rows[0].cells) h.setAttribute('aria-sort', 'none');
    th.setAttribute('aria-sort', dir === 1 ? 'ascending' : 'descending');
    // Blank values always sort last, whichever way.
    rows.sort((a, c) => {
      const x = val(a, i), y = val(c, i);
      if (i === 0) return dir * x.localeCompare(y);
      if (x === '' || y === '') return (x === '') - (y === '');
      return dir * (Number(x) - Number(y));
    });
    body.append(...rows); draw();
  });
  draw();
}
