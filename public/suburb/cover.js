// A cover illustration for suburbs without a photo: the suburb's real outline as a low-poly mosaic (the same
// family as the logo and the Victoria mosaic), a few facets breaking off its edge, on a dark faceted ground.
// Pure and deterministic: the same suburb always gets the same picture. Our own drawing, so no licence needed.

const W = 800, H = 450;
// Colour stops per crime band, all inside the site palette: calm suburbs lean eucalyptus, busy ones sunset.
const RAMPS = {
  0: [[31, 111, 104], [94, 154, 120], [233, 196, 106]],
  1: [[31, 111, 104], [46, 125, 91], [140, 191, 122]],
  2: [[46, 125, 91], [140, 191, 122], [233, 196, 106]],
  3: [[94, 154, 120], [233, 196, 106], [232, 137, 74]],
  4: [[233, 196, 106], [232, 137, 74], [214, 112, 70]],
  5: [[236, 160, 96], [222, 118, 76], [196, 86, 70]],
};
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) || 1; };
const lerp = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
const ramp = (stops, t) => { t = Math.min(1, Math.max(0, t)); const k = t < 0.5 ? 0 : 1, u = t < 0.5 ? t * 2 : (t - 0.5) * 2; return lerp(stops[k], stops[k + 1], u); };
const rgb = (c, k = 1) => `rgb(${c.map((v) => Math.round(Math.min(255, v * k))).join(',')})`;
const f1 = (v) => v.toFixed(1);

// Point in polygon (even-odd), for keeping facets whose centre falls inside the suburb.
function inside([x, y], ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

export function cover(rec, { small = false } = {}) {
  let seed = hash(rec?.id || rec?.name);
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const band = rec?.answers?.crime?.band || 0, stops = RAMPS[band] || RAMPS[0];
  const g = rec?.outline, polys = !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  // Project the biggest ring into the right-hand two thirds of the picture.
  const ring0 = polys.map((p) => p[0]).sort((a, b) => b.length - a.length)[0];
  let ring = null;
  if (ring0?.length > 3) {
    const lat = ring0.reduce((a, p) => a + p[1], 0) / ring0.length, kx = Math.cos(lat * Math.PI / 180);
    const xs = ring0.map((p) => p[0] * kx), ys = ring0.map((p) => -p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const box = { x: W * 0.36, y: H * 0.1, w: W * 0.56, h: H * 0.8 };
    const s = Math.min(box.w / (x1 - x0 || 1), box.h / (y1 - y0 || 1));
    const ox = box.x + (box.w - (x1 - x0) * s) / 2, oy = box.y + (box.h - (y1 - y0) * s) / 2;
    ring = ring0.map((p) => [ox + (p[0] * kx - x0) * s, oy + (-p[1] - y0) * s]);
  }
  // One jittered triangle grid for the whole picture; facets inside the outline get the bright ramp.
  const COLS = small ? 12 : 36, ROWS = small ? 7 : 20, cw = W / COLS, ch = H / ROWS, pt = [];
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) {
    const edge = i === 0 || j === 0 || i === COLS || j === ROWS;
    pt.push([i * cw + (edge ? 0 : (rnd() - 0.5) * cw * 0.8), j * ch + (edge ? 0 : (rnd() - 0.5) * ch * 0.8)]);
  }
  const P = (i, j) => pt[j * (COLS + 1) + i];
  const ground = [], shape = [], shards = [];
  const cx0 = ring ? ring.reduce((a, p) => a + p[0], 0) / ring.length : W * 0.64, cy0 = ring ? ring.reduce((a, p) => a + p[1], 0) / ring.length : H / 2;
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
    for (const t of rnd() > 0.5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) {
      const m = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3];
      const path = (tt) => `M${tt.map((p) => p.map(f1).join(',')).join('L')}Z`;
      if (ring && inside(m, ring)) {
        const col = ramp(stops, m[0] / W * 0.55 + m[1] / H * 0.45 + (rnd() - 0.5) * 0.25);
        shape.push(`<path d="${path(t)}" fill="${rgb(col, 0.82 + rnd() * 0.28)}"/>`);
      } else {
        // Dark eucalyptus ground, lighter towards the top-right glow.
        const k = 0.9 + rnd() * 0.22 + (m[0] / W) * 0.12 - (m[1] / H) * 0.1;
        ground.push(`<path d="${path(t)}" fill="${rgb([22, 48, 44], k)}"/>`);
        // A few facets near the outline break away from it, drifting outwards.
        const dist = Math.hypot(m[0] - cx0, m[1] - cy0);
        if (ring && !small && rnd() < 0.09 && dist < Math.min(W, H) * 0.55) {
          const dx = (m[0] - cx0) / (dist || 1), dy = (m[1] - cy0) / (dist || 1), push = 10 + rnd() * 18, sc = 0.55 + rnd() * 0.3;
          const sh = t.map((p) => [m[0] + (p[0] - m[0]) * sc + dx * push, m[1] + (p[1] - m[1]) * sc + dy * push]);
          shards.push(`<path d="${path(sh)}" fill="${rgb(ramp(stops, rnd()), 0.95)}" opacity="${(0.55 + rnd() * 0.4).toFixed(2)}"/>`);
        }
      }
    }
  }
  const outline = ring ? `M${ring.map((p) => p.map(f1).join(',')).join('L')}Z` : '';
  return `<svg class="cover" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">`
    + `<defs><radialGradient id="cg" cx="80%" cy="10%" r="70%"><stop offset="0" stop-color="#e8894a" stop-opacity=".35"/><stop offset="1" stop-color="#e8894a" stop-opacity="0"/></radialGradient>`
    + `<filter id="cs" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#000" flood-opacity=".35"/></filter></defs>`
    + `<g stroke="rgba(255,255,255,.05)" stroke-width=".6">${ground.join('')}</g><rect width="${W}" height="${H}" fill="url(#cg)"/>`
    + (ring ? `<g filter="url(#cs)"><g stroke="rgba(255,255,255,.22)" stroke-width=".7">${shape.join('')}</g><path d="${outline}" fill="none" stroke="rgba(255,251,246,.55)" stroke-width="1.4" stroke-linejoin="round"/></g>` : '')
    + `<g stroke="rgba(255,255,255,.25)" stroke-width=".6">${shards.join('')}</g></svg>`;
}
