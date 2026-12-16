// Bin day lookup by address for councils that publish one (City of Ballarat). The address goes straight from
// the browser to the council's own open data API; nothing passes through or is kept by this site.
const API = 'https://data.ballarat.vic.gov.au/api/explore/v2.1/catalog/datasets/waste-collection-days/records';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** form: a <form> with one input, followed by an element with class co-bin-out; W: the `co` strings. */
export function mountBinLookup(form, W, loc) {
  if (!form) return;
  const out = form.parentElement.querySelector('.co-bin-out');
  const day = (ymd) => (ymd ? new Date(`${ymd}T12:00:00`).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' }) : '—');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = form.querySelector('input').value.replace(/["\\]/g, '').trim();
    if (q.length < 4) return;
    out.textContent = '…';
    const url = `${API}?select=address,collectionday,nextwaste,nextrecycle,nextgreen,next_glass&where=${encodeURIComponent(`search(address, "${q}")`)}&limit=5`;
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error(r.status);
      const list = (await r.json()).results || [];
      out.innerHTML = list.length ? `<ul class="co-bin-l">${list.map((x) => `<li><b lang="en">${esc(String(x.address).replace(/\s+/g, ' '))}</b><dl>`
        + [['waste', x.nextwaste], ['recycle', x.nextrecycle], ['green', x.nextgreen], ['glass', x.next_glass]].map(([k, v]) => `<dt>${esc(W.binNext[k])}</dt><dd>${esc(day(v))}</dd>`).join('')
        + '</dl></li>').join('')}</ul>` : `<p>${esc(W.binNone)}</p>`;
    } catch { out.innerHTML = `<p>${esc(W.binFail)}</p>`; }
  });
}
