// Drag-along timeline: a line with one stop per value (years, months, ...). Under it sits a native range input,
// so dragging, tapping and arrow keys all work. Changing it fires a bubbling 'tl' event whose detail is the
// value, or '' for the optional "all" stop at the left end. Long series (over 12 stops) label only every
// fifth year plus the ends and the chosen stop, so labels never pile up.
const escA = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function timeline(id, values, { labels = values, counts = [], countLabel = String, all = '', at } = {}) {
  const n = values.length, hasAll = !!all, mx = Math.max(1, ...counts);
  const pos = (k) => (hasAll ? k / n : k / Math.max(1, n - 1)) * 100;
  const start = at != null ? values.indexOf(at) + (hasAll ? 1 : 0) : hasAll ? 0 : n - 1;
  const lab = start === 0 && hasAll ? all : labels[start - (hasAll ? 1 : 0)];
  const dots = values.map((v, i) => {
    const k = i + (hasAll ? 1 : 0), quiet = n > 12 && +v % 5 && i !== 0;
    const near = n > 12 && k !== start && Math.abs(k - start) <= 2;
    return `<span class="tl-dot${quiet ? ' quiet' : ''}${k === start ? ' on' : ''}${near ? ' near' : ''}" style="left:${pos(k)}%">`
      + `<i style="--s:${counts.length ? 0.55 + ((counts[i] || 0) / mx) * 0.9 : 1}"></i><b>${escA(labels[i])}</b>${counts[i] != null ? `<small><span class="tl-sep"> · </span>${escA(countLabel(counts[i]))}<span class="tl-sep">; </span></small>` : ''}</span>`;
  }).join('');
  return `<div class="tl${hasAll ? '' : ' no-all'}" id="${id}" data-v="${escA(JSON.stringify(values))}" data-l="${escA(JSON.stringify(labels))}" data-all="${escA(all)}" style="--at:${pos(start)}%">`
    + `<div class="tl-track">${hasAll ? `<span class="tl-dot all${start === 0 ? ' on' : ''}" style="left:0%"><i></i><b>${escA(all)}</b></span>` : ''}${dots}</div>`
    + `<input type="range" min="0" max="${hasAll ? n : n - 1}" step="1" value="${start}" aria-label="${escA(lab)}" aria-valuetext="${escA(lab)}"></div>`;
}

export function setTimeline(el, v) {
  if (!el) return;
  const values = JSON.parse(el.dataset.v), labels = JSON.parse(el.dataset.l), all = el.dataset.all, hasAll = !!all, n = values.length;
  const i = v === '' || v == null ? -1 : values.findIndex((x) => String(x) === String(v));
  const k = i < 0 ? (hasAll ? 0 : n - 1) : i + (hasAll ? 1 : 0), r = el.querySelector('input');
  r.value = k; r.setAttribute('aria-valuetext', i < 0 && hasAll ? all : labels[k - (hasAll ? 1 : 0)]);
  el.style.setProperty('--at', `${(hasAll ? k / n : k / Math.max(1, n - 1)) * 100}%`);
  el.querySelectorAll('.tl-dot').forEach((d, j) => { d.classList.toggle('on', j === k); d.classList.toggle('near', n > 12 && j !== k && Math.abs(j - k) <= 2); });
}

if (typeof document !== 'undefined') {
  document.addEventListener('input', (e) => {
    const r = e.target.closest?.('.tl input'); if (!r) return;
    const el = r.closest('.tl'), values = JSON.parse(el.dataset.v), hasAll = !!el.dataset.all, k = +r.value;
    const v = hasAll ? (k ? values[k - 1] : '') : values[k];
    setTimeline(el, v); el.dispatchEvent(new CustomEvent('tl', { detail: v, bubbles: true }));
  });
}
