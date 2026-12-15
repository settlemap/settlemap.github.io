// A route's chip colours from PTV's line colour. The text is black or white, whichever reads better on it:
// PTV's own text colour puts white on the orange bus colour, which is too faint to read at chip size.
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** '#RRGGBB' -> { bg, fg }, or null for a missing or malformed colour (the chip keeps its mode colour). */
export function chipColours(c) {
  if (!/^#[0-9a-f]{6}$/i.test(c || '')) return null;
  const l = lum(c);
  return { bg: c, fg: ratio(l, 1) >= ratio(l, lum('#111111')) ? '#FFFFFF' : '#111111' };
}
/** The style attribute for a chip, or ''. */
export const chipStyle = (c) => { const x = chipColours(c); return x ? ` style="--rc:${x.bg};color:${x.fg}"` : ''; };
