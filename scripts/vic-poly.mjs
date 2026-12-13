// Makes public/vic-poly.svg: Victoria as a low-poly mosaic, for the sources page background.
// Run once by hand (node scripts/au-poly.mjs); the output is a fixed asset.
// A jittered grid of triangles, coloured from eucalyptus to sunset, clipped to the state outline.
import { readFile, writeFile } from 'node:fs/promises';

const geo = JSON.parse(await readFile(new URL('../public/states.geojson', import.meta.url), 'utf8'));
const W = 1000, H = 560, LON0 = 140.8, LON1 = 150.1, LAT0 = -33.9, LAT1 = -39.3;
const kx = Math.cos(37 * Math.PI / 180);
const sx = (W - 40) / ((LON1 - LON0) * kx), sy = (H - 40) / (LAT0 - LAT1);
const s = Math.min(sx, sy);
const px = (lon, lat) => [20 + (lon - LON0) * kx * s, 20 + (LAT0 - lat) * s];

// Coastline: every ring of every state, thinned, drawn as one path (small islands dropped).
const rings = [];
for (const f of geo.features.filter((x) => x.properties.st === 'VIC')) {
  const g = f.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  for (const poly of polys) {
    const r = poly[0]; if (r.length < 40) continue;
    const step = Math.max(1, Math.floor(r.length / 900));
    rings.push(r.filter((_, i) => i % step === 0).map(([lo, la]) => px(lo, la).map((v) => v.toFixed(1)).join(',')));
  }
}
const coast = rings.map((r) => `M${r.join('L')}Z`).join('');

// Seeded randomness so the picture is the same each run.
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const COLS = 26, ROWS = 14, cw = W / COLS, ch = H / ROWS;
const pt = [];
for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) {
  const edge = i === 0 || j === 0 || i === COLS || j === ROWS;
  pt.push([i * cw + (edge ? 0 : (rnd() - 0.5) * cw * 0.8), j * ch + (edge ? 0 : (rnd() - 0.5) * ch * 0.8)]);
}
// Colour stops: west eucalyptus, centre sage, east saffron to sunset (the site's palette).
const STOPS = [[0, [31, 111, 104]], [0.4, [94, 154, 120]], [0.75, [233, 196, 106]], [1, [232, 137, 74]]];
const mix = (t) => { t = Math.min(1, Math.max(0, t)); let k = 0; while (k < STOPS.length - 2 && t > STOPS[k + 1][0]) k++;
  const [t0, a] = STOPS[k], [t1, b] = STOPS[k + 1], u = (t - t0) / (t1 - t0); return a.map((v, n) => Math.round(v + (b[n] - v) * u)); };
const tris = [];
const P = (i, j) => pt[j * (COLS + 1) + i];
for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
  const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
  const pair = rnd() > 0.5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]];
  for (const t of pair) {
    const cx = (t[0][0] + t[1][0] + t[2][0]) / 3, cy = (t[0][1] + t[1][1] + t[2][1]) / 3;
    const [r, g, bl] = mix(cx / W * 0.7 + cy / H * 0.3 + (rnd() - 0.5) * 0.12);
    const light = 0.82 + rnd() * 0.18; // facet shading
    tris.push(`<path d="M${t.map((p) => p.map((v) => v.toFixed(1)).join(',')).join('L')}Z" fill="rgb(${Math.round(r * light)},${Math.round(g * light)},${Math.round(bl * light)})"/>`);
  }
}
// A mask (fill plus a thin stroke) instead of a clip path: state borders do not meet exactly, and the
// stroke closes the slivers between them.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><defs><mask id="au"><path d="${coast}" fill="#fff" stroke="#fff" stroke-width="7" stroke-linejoin="round"/></mask></defs>
<g mask="url(#au)" stroke="rgba(255,255,255,.18)" stroke-width=".6">${tris.join('')}</g></svg>`;
await writeFile(new URL('../public/vic-poly.svg', import.meta.url), svg);
console.log(`vic-poly.svg ${(svg.length / 1024).toFixed(0)} KB, ${tris.length} facets`);

// The about page banner: the same mosaic idea across a wide strip, in lighter tints, no coastline.
seed = 21;
const BW = 1600, BH = 520, BC = 26, BR = 9, bw = BW / BC, bh = BH / BR, bp = [];
for (let j = 0; j <= BR; j++) for (let i = 0; i <= BC; i++) {
  const edge = i === 0 || j === 0 || i === BC || j === BR;
  bp.push([i * bw + (edge ? 0 : (rnd() - 0.5) * bw * 0.85), j * bh + (edge ? 0 : (rnd() - 0.5) * bh * 0.85)]);
}
const BPt = (i, j) => bp[j * (BC + 1) + i];
const btris = [];
for (let j = 0; j < BR; j++) for (let i = 0; i < BC; i++) {
  const a = BPt(i, j), b = BPt(i + 1, j), c = BPt(i + 1, j + 1), d = BPt(i, j + 1);
  for (const t of (rnd() > 0.5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]])) {
    const cx = (t[0][0] + t[1][0] + t[2][0]) / 3, cy = (t[0][1] + t[1][1] + t[2][1]) / 3;
    const [r, g, bl] = mix(cx / BW * 0.85 + cy / BH * 0.15 + (rnd() - 0.5) * 0.1);
    const k = 0.5 + rnd() * 0.12; // tint toward white
    const tint = (v) => Math.round(v + (255 - v) * k);
    btris.push(`<path d="M${t.map((p) => p.map((v) => v.toFixed(1)).join(',')).join('L')}Z" fill="rgb(${tint(r)},${tint(g)},${tint(bl)})"/>`);
  }
}
const banner = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BW} ${BH}" preserveAspectRatio="xMidYMid slice"><g stroke="rgba(255,255,255,.35)" stroke-width=".8">${btris.join('')}</g></svg>`;
await writeFile(new URL('../public/poly-banner.svg', import.meta.url), banner);
console.log(`poly-banner.svg ${(banner.length / 1024).toFixed(0)} KB`);
