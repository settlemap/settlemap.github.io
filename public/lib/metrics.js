// Colouring and ranking suburbs by one figure (house price, rent, trip to the city...): the figures come from
// stats.json (m: one array per suburb, positions as in scripts/lib/metrics.mjs).
// The six universities people commute to (content/commute-destinations.json): minutes by public transport.
export const UNI_KEYS = ['unimelb', 'monash', 'rmit', 'deakin', 'latrobe', 'swinburne'];
export const METRIC_KEYS = ['house', 'unit', 'rent', 'cbd', 'train', 'ed', 'edWait', 'green', 'road', 'income', 'age', 'rented', ...UNI_KEYS];

// Suburbs with almost nobody living there are left out of colours and rankings: with a handful of residents the
// Census figures are noise and one sale is "the median", so they would top every list.
export const MIN_POP = 200;
export const metricOf = (row, key) => { const i = METRIC_KEYS.indexOf(key), v = row?.m?.[i]; return typeof v === 'number' && (row.pop ?? 0) >= MIN_POP ? v : null; };

// Five bands of equal size over the suburbs that have the figure, 1 = lowest. Equal counts rather than equal
// widths, so a few very dear suburbs don't squash everyone else into one colour.
export function bandsFor(rows, key) {
  const vals = rows.map((r) => metricOf(r, key)).filter((v) => v != null).sort((a, b) => a - b);
  if (!vals.length) return { cuts: [], band: () => 0 };
  const cuts = [1, 2, 3, 4].map((q) => vals[Math.min(vals.length - 1, Math.floor((q * vals.length) / 5))]);
  const band = (v) => (v == null ? 0 : 1 + cuts.filter((c) => v >= c).length);
  return { cuts, band, min: vals[0], max: vals[vals.length - 1] };
}

// Ranked list: lowest first for prices, trips and distances (what people look for), highest first otherwise.
export const LOW_IS_GOOD = new Set(['house', 'unit', 'rent', 'cbd', 'train', 'ed', 'edWait', 'road', ...UNI_KEYS]);
export function rankBy(rows, key) {
  const dir = LOW_IS_GOOD.has(key) ? 1 : -1;
  return rows.filter((r) => metricOf(r, key) != null).sort((a, b) => dir * (metricOf(a, key) - metricOf(b, key)));
}

// One figure as people read it.
export function fmtMetric(key, v, zh) {
  if (v == null) return '';
  const money = (x) => zh ? `$${x >= 1e6 ? Math.round(x / 1e4) : Math.round(x / 1e3) / 10}万` : (x >= 1e6 ? `$${(x / 1e6).toFixed(x >= 1e7 ? 0 : 2).replace(/\.?0+$/, '')}${zh ? '百万' : 'm'}` : `$${Math.round(x / 1000)}k`);
  switch (key) {
    case 'house': case 'unit': return money(v);
    case 'rent': return zh ? `每周 $${v}` : `$${v}/wk`;
    case 'income': return zh ? `每周 $${v.toLocaleString('en-AU')}` : `$${v.toLocaleString('en-AU')}/wk`;
    case 'cbd': case 'unimelb': case 'monash': case 'rmit': case 'deakin': case 'latrobe': case 'swinburne': return zh ? `${v} 分钟` : `${v} min`;
    case 'edWait': return zh ? `${Math.floor(v / 60)} 小时 ${v % 60} 分` : `${Math.floor(v / 60)} h ${v % 60} min`;
    case 'train': case 'ed': return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${zh ? '公里' : 'km'}`;
    case 'age': return zh ? `${v} 岁` : `${v}`;
    case 'green': case 'road': case 'rented': return `${Math.round(v * 100)}%`;
    default: return String(v);
  }
}
