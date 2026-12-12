// Parse the NSW RFS fdrToban.xml feed into plain district records.
const tag = (xml, name) => (xml.match(new RegExp(`<${name}>([^<]*)</${name}>`)) || [])[1]?.trim() ?? '';
const unesc = (s) => s.replace(/&amp;/g, '&').replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
// Australian Fire Danger Rating System levels, lowest first; "NO RATING" and unknown words map to 0.
export const LEVELS = ['none', 'moderate', 'high', 'extreme', 'catastrophic'];
export const levelOf = (s) => Math.max(0, LEVELS.indexOf(String(s).trim().toLowerCase()));

export function parseFireDanger(xml) {
  return xml.split('<District>').slice(1).map((d) => ({
    name: unesc(tag(d, 'Name')),
    councils: unesc(tag(d, 'Councils')).split(';').map((c) => c.trim()).filter(Boolean),
    today: levelOf(tag(d, 'DangerLevelToday')),
    tomorrow: levelOf(tag(d, 'DangerLevelTomorrow')),
    banToday: /^yes$/i.test(tag(d, 'FireBanToday')),
    banTomorrow: /^yes$/i.test(tag(d, 'FireBanTomorrow')),
  })).filter((d) => d.name);
}
