// Wildlife helpers shared by the suburb page and the home map: the GBIF question for one species near a point
// (the same filters the build used, so counts match the list), reading its month facet, and finding the busiest
// months and matching names when searching a list.

const API = 'https://api.gbif.org/v1/occurrence/search';

// One species within km of [lat, lon], 2021–2026, open licences, the site's datasets: monthly counts only.
export function monthUrl({ taxonKey, lat, lon, km = 3, datasets = [] }) {
  const p = new URLSearchParams();
  for (const k of datasets) p.append('datasetKey', k);
  p.append('license', 'CC0_1_0'); p.append('license', 'CC_BY_4_0');
  p.set('year', '2021,2026'); p.set('taxonKey', String(taxonKey));
  p.set('geoDistance', `${lat},${lon},${km}km`);
  p.set('limit', '0'); p.set('facet', 'month');
  return `${API}?${p}`;
}

// GBIF's answer to twelve counts, January first. Missing months are 0.
export function monthsFrom(json) {
  const m = Array(12).fill(0);
  const counts = json?.facets?.find((f) => f.field === 'MONTH')?.counts || [];
  for (const c of counts) { const i = +c.name - 1; if (i >= 0 && i < 12) m[i] = c.count; }
  return m;
}

// The n busiest months (indices), most first; none when nothing was recorded.
export function peakMonths(m, n = 3) {
  return m.map((v, i) => [v, i]).filter(([v]) => v > 0).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, n).map(([, i]) => i);
}

// Does a species row match a search? Case and accents ignored; any of the names counts.
const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export function nameMatch(names, q) {
  const t = fold(q).trim();
  if (!t) return true;
  return names.some((x) => fold(x).includes(t));
}

// Photo and introduction for one species (from /wildlife/sp/<key>.json), with the credits their licences ask
// for: photo author, licence (linked) and Commons page; Wikipedia article and CC BY-SA 4.0 for the text.
// Chinese pages use the Chinese article when there is one, otherwise the English one. Returns '' when empty.
const escH = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WORDS = {
  en: { photo: 'Photo', wiki: 'Wikipedia', lic: 'CC BY-SA 4.0', alt: 'Photo of {n}' },
  zh: { photo: '照片', wiki: '维基百科', lic: 'CC BY-SA 4.0', alt: '{n}的照片' },
};
export function mediaHtml(m, { zh = false, name = '', size = 'big' } = {}) {
  if (!m || (!m.img && !m.en && !m.zh)) return '';
  const W = WORDS[zh ? 'zh' : 'en'];
  const useZh = zh && m.zh, text = useZh ? m.zh : m.en, title = useZh ? m.zhT : m.enT, wl = useZh ? 'zh' : 'en';
  const fig = m.img ? `<figure class="wm-fig wm-${size}"><img src="${escH(m.img)}" alt="${escH(W.alt.replace('{n}', name))}" loading="lazy" decoding="async" referrerpolicy="no-referrer"><figcaption>${escH(W.photo)}: ${escH(String(m.by || "unknown").replace(/\s*\(?\s*https?:\S*\s*\)?/g, "").trim() || "unknown")} · ${m.licUrl ? `<a href="${escH(m.licUrl)}" target="_blank" rel="noopener license">${escH(m.lic)}</a>` : escH(m.lic)} · <a href="${escH(m.page)}" target="_blank" rel="noopener">Wikimedia Commons</a></figcaption></figure>` : '';
  const intro = text ? `<p class="wm-intro">${escH(text)} <span class="wm-src"><a href="https://${wl}.wikipedia.org/wiki/${encodeURIComponent(String(title).replace(/ /g, '_'))}" target="_blank" rel="noopener">${escH(W.wiki)}</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener license">${W.lic}</a></span></p>` : '';
  return fig + intro;
}
