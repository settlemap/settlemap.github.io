// Draws public/contours.svg: topographic contour lines from a made-up smooth landscape,
// used as the faint background of the detail pages. Run once; the output is committed.
//   node scripts/contours.mjs
import { writeFile } from 'node:fs/promises';

const W = 1600, H = 1000, STEP = 10; // grid cell in px
// Deterministic hills: a sum of soft bumps, so the lines look like terrain and every run is the same.
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const hills = Array.from({ length: 34 }, () => ({ x: rnd() * W, y: rnd() * H, r: 120 + rnd() * 340, h: (rnd() - .35) * 2 }));
const field = (x, y) => hills.reduce((s, b) => s + b.h * Math.exp(-((x - b.x) ** 2 + (y - b.y) ** 2) / (2 * b.r * b.r)), 0);

const cols = W / STEP + 1, rows = H / STEP + 1;
const v = Array.from({ length: rows }, (_, j) => Array.from({ length: cols }, (_, i) => field(i * STEP, j * STEP)));
const flat = v.flat(), lo = Math.min(...flat), hi = Math.max(...flat);

// Marching squares: one segment list per level, then joined into polylines.
const r1 = (n) => Math.round(n * 10) / 10;
function segments(level) {
  const out = [];
  const lerp = (a, b, pa, pb) => { const t = (level - a) / (b - a); return [pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t]; };
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
    const a = v[j][i], b = v[j][i + 1], c = v[j + 1][i + 1], d = v[j + 1][i];
    const x = i * STEP, y = j * STEP;
    const P = { a: [x, y], b: [x + STEP, y], c: [x + STEP, y + STEP], d: [x, y + STEP] };
    const e = [];
    if ((a > level) !== (b > level)) e.push(lerp(a, b, P.a, P.b));
    if ((b > level) !== (c > level)) e.push(lerp(b, c, P.b, P.c));
    if ((c > level) !== (d > level)) e.push(lerp(c, d, P.c, P.d));
    if ((d > level) !== (a > level)) e.push(lerp(d, a, P.d, P.a));
    if (e.length === 2) out.push(e);
    else if (e.length === 4) out.push([e[0], e[1]], [e[2], e[3]]);
  }
  return out;
}
function join(segs) {
  const key = (p) => `${r1(p[0])},${r1(p[1])}`;
  const ends = new Map();
  for (const s of segs) for (const p of s) { const k = key(p); (ends.get(k) || ends.set(k, []).get(k)).push(s); }
  const used = new Set(), lines = [];
  for (const s of segs) {
    if (used.has(s)) continue;
    used.add(s);
    const line = [s[0], s[1]];
    for (const dir of [1, 0]) {
      for (;;) {
        const tip = dir ? line[line.length - 1] : line[0];
        const next = (ends.get(key(tip)) || []).find((t) => !used.has(t));
        if (!next) break;
        used.add(next);
        const far = key(next[0]) === key(tip) ? next[1] : next[0];
        dir ? line.push(far) : line.unshift(far);
      }
    }
    if (line.length > 6) lines.push(line);
  }
  return lines;
}
const paths = [];
const LEVELS = 44;
for (let n = 1; n < LEVELS; n++) {
  const level = lo + ((hi - lo) * n) / LEVELS;
  for (const line of join(segments(level))) {
    // Every fifth line is an index contour, drawn a little heavier, as on real topo maps.
    const d = 'M' + line.filter((_, k) => k % 2 === 0 || k === line.length - 1).map((p) => `${Math.round(p[0])} ${Math.round(p[1])}`).join('L');
    paths.push(`<path d="${d}"${n % 5 === 0 ? ' class="i"' : ''}/>`);
  }
}
// One file per mode colour: travel blue, and the teal of Area safety.
for (const [file, colour] of [['contours.svg', '#2a5f9e'], ['contours-teal.svg', '#1f6f68']]) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><style>path{fill:none;stroke:${colour};stroke-width:1;opacity:.5}.i{stroke-width:1.6;opacity:.8}</style>${paths.join('')}</svg>\n`;
  await writeFile(new URL(`../public/${file}`, import.meta.url), svg);
  console.log(`${file}: ${paths.length} lines, ${(svg.length / 1024).toFixed(0)} KB`);
}
