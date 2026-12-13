// Builds the site logo from public/states.geojson: a simple low-poly Victoria (the state the site covers)
// (a few big colour facets, no lines).
//   public/logo.svg     mark only, for the header next to the name
//   public/favicon.svg  mark on a dark rounded tile, for tabs and app icons
// PNG icons are rendered from favicon.svg with headless Chrome: node scripts/logo.mjs --png
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const geo = JSON.parse(readFileSync('public/states.geojson', 'utf8'));

// Equirectangular projection, x squeezed by cos(mid latitude).
const K = Math.cos((37 * Math.PI) / 180);
const proj = ([lon, lat]) => [lon * K, -lat];

// Douglas–Peucker simplification (open ring: GeoJSON repeats the first point last).
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    let max = 0, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / len;
      if (d > max) { max = d; idx = i; }
    }
    if (max > tol) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

const area = (r) => Math.abs(r.reduce((s, [x, y], i) => { const [x2, y2] = r[(i + 1) % r.length]; return s + x * y2 - x2 * y; }, 0) / 2);

// Keep the mainland pieces and Tasmania; drop small islands that turn to noise at icon size.
const rings = [];
for (const f of geo.features.filter((x) => x.properties.st === 'VIC')) {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const p of polys) {
    const r = p[0].map(proj);
    if (area(r) > 0.05) rings.push(r);
  }
}
const all = rings.flat();
const minX = Math.min(...all.map((p) => p[0])), maxX = Math.max(...all.map((p) => p[0]));
const minY = Math.min(...all.map((p) => p[1])), maxY = Math.max(...all.map((p) => p[1]));

function outline(box, pad) {
  const s = (box - 2 * pad) / Math.max(maxX - minX, maxY - minY);
  const ox = (box - (maxX - minX) * s) / 2, oy = (box - (maxY - minY) * s) / 2;
  return rings
    .map((r) => simplify(r.slice(0, -1).map(([x, y]) => [ox + (x - minX) * s, oy + (y - minY) * s]), 0.3))
    .filter((r) => r.length > 3)
    .map((r) => 'M' + r.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z')
    .join('');
}

// Five big facets: eucalyptus in the west through to a sunset orange in the east (the site's palette).
const FACETS = [
  ['M0 0H26L20 34 0 40Z', '#1f6f68'],
  ['M26 0H46L40 30 20 34Z', '#2e7d5b'],
  ['M46 0H64V30L40 30Z', '#e9c46a'],
  ['M0 40 20 34 40 30 34 64H0Z', '#2a8a72'],
  ['M40 30H64V64H34Z', '#e8894a'],
];

function mark(id, box, pad) {
  const d = outline(box, pad);
  const k = box / 64;
  // A mask (not a clipPath) so a hairline stroke closes the seams between states.
  return `<mask id="${id}"><path d="${d}" fill="#fff" stroke="#fff" stroke-width="${(0.5 * k).toFixed(2)}" stroke-linejoin="round"/></mask>` +
    `<g mask="url(#${id})"><g transform="scale(${k})">${FACETS.map(([p, c]) => `<path d="${p}" fill="${c}"/>`).join('')}</g></g>`;
}

const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${mark('vic', 64, 2)}</svg>\n`;
const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#16302c"/>${mark('vic', 64, 8)}</svg>\n`;
writeFileSync('public/logo.svg', logo);
writeFileSync('public/favicon.svg', favicon);
console.log('logo.svg', logo.length, 'bytes; favicon.svg', favicon.length, 'bytes');

if (process.argv.includes('--png')) {
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const dir = mkdtempSync(join(tmpdir(), 'logo-'));
  // Square, no rounded corners: iOS and Android apply their own mask.
  const square = favicon.replace('rx="14"', 'rx="0"');
  for (const [name, size] of [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) {
    const html = join(dir, 'i.html');
    writeFileSync(html, `<style>html,body{margin:0;background:#16302c}svg{display:block;width:${size}px;height:${size}px}</style>${square}`);
    execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
      `--window-size=${size},${size}`, `--screenshot=${join(process.cwd(), 'public', name)}`, `file://${html}`], { stdio: 'ignore' });
    console.log(name, size);
  }
  // Share image for link previews: mark + name on the dark ink background.
  const og = join(dir, 'og.html');
  writeFileSync(og, `<style>html,body{margin:0}body{width:1200px;height:630px;background:#16302c;display:flex;align-items:center;gap:56px;padding:0 96px;box-sizing:border-box;font-family:-apple-system,'Helvetica Neue',Arial,sans-serif;color:#fff}
svg{width:300px;height:300px;flex:none}h1{margin:0;font-size:76px;letter-spacing:-.02em;line-height:1.05}p{margin:22px 0 0;font-size:32px;line-height:1.35;color:rgba(255,255,255,.72)}</style>
${logo}<div><h1>SettleMap Victoria</h1><p>Crime, crashes, bushfire, flood and rent for every Victorian suburb.</p></div>`);
  execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--window-size=1200,630', `--screenshot=${join(process.cwd(), 'public', 'og.png')}`, `file://${og}`], { stdio: 'ignore' });
  console.log('og.png 1200x630');
  rmSync(dir, { recursive: true, force: true });
}
