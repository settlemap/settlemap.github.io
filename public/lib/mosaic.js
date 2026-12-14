// Detail pages' background: a low-poly mosaic of triangles that fills the screen, in the colour of the
// page's own data, and that shifts as you scroll (the corners drift, a band of light moves down the mesh).
// Reads <body data-bg-seed data-bg-tone data-bg-density>; under reduced motion it stays still.
export function redrawMosaic() { if (state) draw(); }
import { stillMotion } from './preview.js';

function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) || 1; }
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

// Page data -> colour. Travel verdicts match the month dots; spot kinds match the map pins.
export const TONES = {
  best: '#2b9a66', good: '#c48a00', hot: '#e8590c', cool: '#5f7399', wet: '#3f72c9',
  attraction: '#0f766e', restaurant: '#c2410c', cafe: '#8a5a2b', landmark: '#2a5f9e', event: '#7048e8',
  gov: '#1f6f68', cath: '#7048e8', ind: '#b45309',
  wait1: '#2b9a66', wait2: '#d08a3c', wait3: '#e8590c',
};

let state = null;

/** Starts or recolours the mosaic. tone: a key of TONES or a '#rrggbb' colour; density 0..1 makes the triangles smaller. */
export function startMosaic(tone = document.body.dataset.bgTone, density = +(document.body.dataset.bgDensity ?? .5)) {
  const body = document.body, seed = body.dataset.bgSeed;
  if (!seed) return;
  const colour = ((tone?.[0] === '#' ? tone : TONES[tone]) || (body.dataset.mode === 'travel' ? '#2a5f9e' : '#1f6f68')).toLowerCase();
  body.style.setProperty('--bg-tint', colour);
  if (state) { state.colour = colour; state.seed = hash(seed); state.target = density; build(); draw(); return; }
  const canvas = document.createElement('canvas');
  canvas.className = 'bg-mosaic'; canvas.setAttribute('aria-hidden', 'true');
  body.prepend(canvas);
  body.classList.add('has-mosaic');
  state = { canvas, ctx: canvas.getContext('2d'), seed: hash(seed), colour, target: density, pts: [], tris: [], cols: 0, rows: 0 };
  // Phones fire resize whenever the address bar slides; rebuild only when the width really changes.
  let lastW = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== lastW) { lastW = innerWidth; build(); draw(); } }, { passive: true });
  let queued = false;
  addEventListener('scroll', () => { if (!queued && !stillMotion()) { queued = true; requestAnimationFrame(() => { queued = false; draw(); }); } }, { passive: true });
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', draw);
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  build(); draw();
}

// A jittered grid split into triangles; each corner keeps its own phase so it can drift on scroll.
function build() {
  // Tall enough for the screen with the address bar hidden; a soft background needs no more than 1.5x pixels.
  const s = state, W = innerWidth, H = Math.max(innerHeight, screen.height || 0), dpr = Math.min(1.5, devicePixelRatio || 1);
  s.canvas.style.height = H + 'px'; s.H = H;
  s.canvas.width = W * dpr; s.canvas.height = H * dpr; s.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cell = 150 - 40 * Math.max(0, Math.min(1, s.target)) - (W < 600 ? 20 : 0); // busier data, smaller facets
  s.cols = Math.ceil(W / cell) + 1; s.rows = Math.ceil(H / cell) + 1;
  let r = s.seed; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  s.cw = W / (s.cols - 1); s.ch = H / (s.rows - 1);
  s.pts = [];
  for (let j = 0; j < s.rows; j++) for (let i = 0; i < s.cols; i++) {
    const edgeX = i === 0 || i === s.cols - 1, edgeY = j === 0 || j === s.rows - 1;
    s.pts.push({ x: i * s.cw, y: j * s.ch, jx: edgeX ? 0 : (rnd() - .5) * s.cw * .7, jy: edgeY ? 0 : (rnd() - .5) * s.ch * .7,
      ph: rnd() * Math.PI * 2, amp: edgeX || edgeY ? 0 : .3 + rnd() * .3 });
  }
  s.tris = [];
  const at = (i, j) => j * s.cols + i;
  for (let j = 0; j < s.rows - 1; j++) for (let i = 0; i < s.cols - 1; i++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
    if (rnd() < .5) s.tris.push([a, b, c, rnd()], [a, c, d, rnd()]); else s.tris.push([a, b, d, rnd()], [b, c, d, rnd()]);
  }
}

// Each data colour scrolls into a chosen neighbour (start -> end), never round the whole wheel: the pairs are
// picked by hand to stay in calm, natural colours (eucalyptus, sea, sand, clay) and to avoid the yellow-green and
// magenta that a plain hue turn runs into. Colours not listed fall back to the default teal pair.
const END = {
  '#2b9a66': '#2a8a8c', '#c48a00': '#b8703a', '#e8590c': '#c0564f', '#5f7399': '#3f7f8f', '#3f72c9': '#2f8f9d',
  '#0f766e': '#3a8a4f', '#c2410c': '#b7791f', '#8a5a2b': '#7d6a3a', '#2a5f9e': '#5a5aa0', '#7048e8': '#3f6fb8',
  '#1f6f68': '#2f7f9a', '#b45309': '#9c6b2e', '#d08a3c': '#c27a55',
  // Suburb crime bands (render.js BAND): green, light green, gold, orange, red.
  '#2e7d5b': '#2a8a8c', '#8cbf7a': '#4f9e86', '#e9c46a': '#d9945a', '#e8834a': '#c76a58', '#c8443c': '#b0605a',
};
const mixc = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);

// Softens a colour for a large field: saturation at most .4 and lightness kept in a middle band, so a whole screen
// of it is easy on the eyes and dark text over the half-strength version stays readable.
function calm([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let l = (mx + mn) / 2; if (!d) return [r * 255, g * 255, b * 255];
  let sat = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  sat = Math.min(sat, .4); l = Math.min(.6, Math.max(.38, l));
  // Yellows and ambers turn olive when they are dark, so they keep a lighter floor (h is in sixths of the wheel).
  if (h >= .55 && h <= 1.25) l = Math.max(l, .52);
  const c = (1 - Math.abs(2 * l - 1)) * sat, x = c * (1 - Math.abs((h % 2) - 1)), m = l - c / 2;
  const [R, G, B] = h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x] : h < 4 ? [0, x, c] : h < 5 ? [x, 0, c] : [c, 0, x];
  return [(R + m) * 255, (G + m) * 255, (B + m) * 255];
}

/** The three colour stops (deep, the colour, a pale cream end) at scroll position p (0 top .. 1 bottom). */
export function palette(colourHex, p, dark = false) {
  const start = hex(colourHex), end = hex(END[colourHex] || '#2f7f9a');
  const c = calm(mixc(start, end, p));
  const deep = mixc(c, [16, 34, 38], .22), pale = mixc(c, [243, 234, 214], .55);
  return dark ? [mixc(deep, [8, 12, 16], .55), mixc(c, [8, 12, 16], .45), mixc(pale, [8, 12, 16], .55)] : [deep, c, pale];
}
const along = ([a, b, c], t) => (t < .5 ? mixc(a, b, t * 2) : mixc(b, c, (t - .5) * 2));

function draw() {
  const s = state; if (!s) return;
  const W = innerWidth, H = s.H, ctx = s.ctx;
  const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  const p = stillMotion() ? 0 : Math.min(1, scrollY / max); // 0 at the top of the page, 1 at the bottom
  const dark = document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  // Scrolling moves the palette from the data colour to its chosen neighbour.
  const st = palette(s.colour, p, dark);
  // Corners drift as the page scrolls.
  const pos = s.pts.map((q) => {
    const t = q.ph + p * Math.PI * 2.2;
    return [q.x + q.jx + Math.cos(t) * q.amp * s.cw, q.y + q.jy + Math.sin(t * 1.3) * q.amp * s.ch];
  });
  ctx.clearRect(0, 0, W, H);
  for (const [a, b, c, n] of s.tris) {
    const A = pos[a], B = pos[b], C = pos[c];
    const cy = (A[1] + B[1] + C[1]) / 3 / H, cx = (A[0] + B[0] + C[0]) / 3 / W;
    // Position along the colour ramp: diagonal across the screen, pushed along as you scroll, plus a little per facet.
    const t = Math.min(1, Math.max(0, .62 * cx + .38 * cy - .35 + p * .9 + (n - .5) * .16));
    const shade = 1 + (n - .5) * .16; // each facet a touch lighter or darker, like light on a folded surface
    const col = along(st, t).map((v) => Math.round(Math.min(255, v * shade)));
    ctx.fillStyle = `rgb(${col.join(',')})`;
    ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.lineTo(C[0], C[1]); ctx.closePath();
    ctx.fill();
    // Seams: faint behind the content column, clear out at the sides where nothing is written on top.
    const dx = Math.abs((A[0] + B[0] + C[0]) / 3 - W / 2), inner = Math.min(400, W * .36);
    const edge = Math.min(1, Math.max(0, (dx - inner) / 220));
    ctx.strokeStyle = `rgba(255,255,255,${dark ? .05 + .17 * edge : .1 + .5 * edge})`;
    ctx.lineWidth = .6 + .6 * edge; ctx.stroke();
  }
}
