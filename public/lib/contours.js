// Topographic contour lines for the detail pages' background, drawn from a made-up smooth landscape.
// Each page passes its own seed (so every place has its own terrain) and a density from its data
// (rainfall, enrolments, waiting time), and gets back an SVG string. Runs in the browser and in Node.

// String -> 32-bit seed (FNV-1a), then a small deterministic generator.
function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) || 1; }

/**
 * @param {string} seed  any stable id, e.g. the page path
 * @param {string} colour  stroke colour, e.g. '#2a5f9e'
 * @param {number} density  0..1: how many contour levels (a calm page 0, a busy one 1)
 */
export function contourSvg(seed, colour, density = .5) {
  const W = 1600, H = 1000, STEP = 16;
  let s = hash(seed);
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const hills = Array.from({ length: 30 }, () => ({ x: rnd() * W, y: rnd() * H, r: 120 + rnd() * 340, h: (rnd() - .35) * 2 }));
  const cols = W / STEP + 1, rows = H / STEP + 1;
  const v = [];
  let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < rows; j++) {
    const row = [];
    for (let i = 0; i < cols; i++) {
      const x = i * STEP, y = j * STEP;
      let z = 0;
      for (const b of hills) z += b.h * Math.exp(-((x - b.x) ** 2 + (y - b.y) ** 2) / (2 * b.r * b.r));
      row.push(z); if (z < lo) lo = z; if (z > hi) hi = z;
    }
    v.push(row);
  }
  const levels = Math.round(18 + Math.max(0, Math.min(1, density)) * 34);
  let d1 = '', d2 = '';
  for (let n = 1; n < levels; n++) {
    const level = lo + ((hi - lo) * n) / levels;
    let d = '';
    // Marching squares, written as separate short segments: simpler than joining, and the SVG stays small at this grid.
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
      const a = v[j][i], b = v[j][i + 1], c = v[j + 1][i + 1], e = v[j + 1][i];
      const x = i * STEP, y = j * STEP, pts = [];
      const cut = (p, q, x1, y1, x2, y2) => { const t = (level - p) / (q - p); pts.push(`${Math.round(x1 + (x2 - x1) * t)} ${Math.round(y1 + (y2 - y1) * t)}`); };
      if ((a > level) !== (b > level)) cut(a, b, x, y, x + STEP, y);
      if ((b > level) !== (c > level)) cut(b, c, x + STEP, y, x + STEP, y + STEP);
      if ((c > level) !== (e > level)) cut(c, e, x + STEP, y + STEP, x, y + STEP);
      if ((e > level) !== (a > level)) cut(e, a, x, y + STEP, x, y);
      if (pts.length >= 2) d += `M${pts[0]}L${pts[1]}`;
      if (pts.length === 4) d += `M${pts[2]}L${pts[3]}`;
    }
    // Every fifth line is an index contour, a little heavier, as on real topo maps.
    if (n % 5 === 0) d2 += d; else d1 += d;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><path d="${d1}" fill="none" stroke="${colour}" stroke-width="1" stroke-linecap="round" opacity=".5"/><path d="${d2}" fill="none" stroke="${colour}" stroke-width="1.6" stroke-linecap="round" opacity=".8"/></svg>`;
}

// Page data -> colour. Travel verdicts match the month dots; spot kinds match the map pins.
export const TONES = {
  best: '#2b9a66', good: '#c48a00', hot: '#e8590c', cool: '#5f7399', wet: '#3f72c9',
  attraction: '#0f766e', restaurant: '#c2410c', cafe: '#8a5a2b', landmark: '#2a5f9e', event: '#7048e8',
  gov: '#1f6f68', cath: '#7048e8', ind: '#b45309',
  wait1: '#2b9a66', wait2: '#c48a00', wait3: '#e8590c',
};

/** Paints the page background from <body data-bg-seed data-bg-tone data-bg-density>. */
export function paintBackground(tone = document.body.dataset.bgTone, density = +(document.body.dataset.bgDensity ?? .5)) {
  const b = document.body, seed = b.dataset.bgSeed;
  if (!seed) return;
  const colour = TONES[tone] || getComputedStyle(b).getPropertyValue('--brand').trim() || '#1f6f68';
  const svg = contourSvg(seed, colour, density);
  b.style.setProperty('--bg-lines', `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
  b.style.setProperty('--bg-tint', colour);
}
