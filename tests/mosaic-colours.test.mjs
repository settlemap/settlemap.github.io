// Every background colour the mosaic can draw must keep the page text readable and the field easy on the eyes.
import { describe, it, expect } from 'vitest';
import { palette, TONES } from '../public/lib/mosaic.js';
import { BAND } from '../public/suburb/render.js';

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
const lum = (c) => { const [r, g, b] = c.map((v) => { v = Math.min(255, v) / 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
// Chroma (how far from grey), 0..1: what makes a big field glaring, unlike HSL saturation, which is high for dark muted colours too.
const sat = (c) => (Math.max(...c) - Math.min(...c)) / 255;

const INK = hex('#16302c'), MUTED_T = hex('#4f5a66'), MUTED_S = hex('#56614f'), WASH = hex('#f7f7f4'), WHITE = [255, 255, 255];
const tones = [...new Set([...Object.values(TONES), ...BAND.filter(Boolean), '#1f6f68', '#2a5f9e'])];
// Every colour a facet can take: each scroll position, along the whole ramp, at both ends of the facet shading.
function* facets(tone) {
  for (let p = 0; p <= 1.001; p += .1) {
    const [a, b, c] = palette(tone, p);
    for (let t = 0; t <= 1.001; t += .1) {
      const col = t < .5 ? mix(a, b, t * 2) : mix(b, c, (t - .5) * 2);
      for (const sh of [.92, 1.08]) yield col.map((v) => Math.min(255, v * sh));
    }
  }
}

describe('mosaic colours', () => {
  for (const tone of tones) {
    it(`${tone}: readable and calm`, () => {
      let onBg = 99, onCard = 99, mutedCard = 99, maxSat = 0;
      for (const f of facets(tone)) {
        const bg = mix(WASH, f, .35); // suburb pages: 35%-strength mosaic, headings sit on it
        const card = mix(f, WHITE, .8); // glass cards: 80% white over the mosaic
        onBg = Math.min(onBg, contrast(INK, bg)); onCard = Math.min(onCard, contrast(INK, card));
        mutedCard = Math.min(mutedCard, contrast(MUTED_T, card), contrast(MUTED_S, card)); maxSat = Math.max(maxSat, sat(f));
      }
      expect(onBg).toBeGreaterThanOrEqual(7); // WCAG AAA for headings on the background
      expect(onCard).toBeGreaterThanOrEqual(7);
      expect(mutedCard).toBeGreaterThanOrEqual(4.5); // grey notes in cards: WCAG AA for body text
      expect(maxSat).toBeLessThanOrEqual(.45); // no glaring full-saturation field
    });
  }
});

// Dark theme: light text on dark glass cards (travel.css: --glass rgba(23,29,43,.74), --ink, --muted).
describe('mosaic colours, dark theme', () => {
  const INK_D = hex('#e7ebf3'), MUTED_D = hex('#98a2b8'), GLASS_D = [23, 29, 43];
  for (const tone of tones) {
    it(`${tone}: readable on dark cards`, () => {
      let ink = 99, muted = 99;
      for (let p = 0; p <= 1.001; p += .1) {
        const [a, b, c] = palette(tone, p, true);
        for (let t = 0; t <= 1.001; t += .1) {
          const col = t < .5 ? mix(a, b, t * 2) : mix(b, c, (t - .5) * 2);
          for (const sh of [.92, 1.08]) {
            const card = mix(col.map((v) => Math.min(255, v * sh)), GLASS_D, .74);
            ink = Math.min(ink, contrast(INK_D, card)); muted = Math.min(muted, contrast(MUTED_D, card));
          }
        }
      }
      expect(ink).toBeGreaterThanOrEqual(7);
      expect(muted).toBeGreaterThanOrEqual(4.5);
    });
  }
});
