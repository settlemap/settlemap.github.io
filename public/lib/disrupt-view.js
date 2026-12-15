// Drawing helpers for /disruptions/: the piece of track between two stations, and the short station diagram.

const d2 = (p, s) => (p[0] - s[3]) ** 2 + (p[1] - s[2]) ** 2;
const near = (path, s) => path.reduce((b, p, i) => (d2(p, s) < d2(path[b], s) ? i : b), 0);

/** The track between stations[a] and stations[b] ([code, name, lat, lng]), as [lng, lat] points, ends on the stations. */
export function segment(path, stations, a, b) {
  const A = stations[a], B = stations[b];
  if (!A || !B) return [];
  if (a === b || !path?.length) return [[A[3], A[2]], [B[3], B[2]]];
  let i = near(path, A), j = near(path, B);
  const mid = i <= j ? path.slice(i, j + 1) : path.slice(j, i + 1).reverse();
  return [[A[3], A[2]], ...mid, [B[3], B[2]]];
}

/**
 * The line as a short list for the diagram: each station in the stretch, one either side (where you change to the
 * bus, or where trains still run), the line's ends, and gaps in between.
 * -> [{ i, name, hit, end } | { gap: n }]
 */
export function diagram(stations, a, b, most = 9) {
  const keep = new Set([0, stations.length - 1, Math.max(0, a - 1), Math.min(stations.length - 1, b + 1)]);
  // A long stretch shows its first and last few stations; the count of the rest stands in a gap.
  const long = b - a + 1 > most;
  for (let i = a; i <= b; i++) if (!long || i < a + 3 || i > b - 3) keep.add(i);
  const out = [];
  let last = -1;
  for (const i of [...keep].sort((x, y) => x - y)) {
    if (i - last > 1) out.push({ gap: i - last - 1, hit: last >= a && i <= b });
    out.push({ i, name: stations[i][1], hit: i >= a && i <= b, end: i === 0 || i === stations.length - 1 });
    last = i;
  }
  return out;
}

// Last service is taken as 1am: Melbourne's metro trains mostly stop between midnight and 1am on weeknights.
const LAST = 25 * 60;
const melb = (d) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Melbourne', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute }; };

/**
 * Whether a notice is in force right now, in Melbourne time: 'now', 'later' (starts later, the same day for daily
 * hours) or 'off' (daily hours, not tonight any more or not yet started). For daily hours also the last night it runs.
 * -> { state, startsMin?, lastNight? }
 */
export function status(x, now = new Date()) {
  const t = now.getTime(), start = x.start ? Date.parse(x.start) : -Infinity, end = x.end ? Date.parse(x.end) : Infinity;
  if (t >= end) return { state: 'off' };
  if (!x.hours) return { state: t >= start ? 'now' : 'later' };
  const { from, to } = x.hours, stop = to == null ? LAST : to <= from ? to + 1440 : to;
  const m = melb(now), endM = Number.isFinite(end) ? melb(new Date(end)) : null;
  // The last evening it runs: the end date, or the day before when it ends in the small hours.
  const lastNight = endM ? (endM.min < from ? new Date(Date.parse(`${endM.day}T12:00:00Z`) - 864e5).toISOString().slice(0, 10) : endM.day) : null;
  const inTonight = m.min >= from && m.min < Math.min(stop, 1440);
  const inLastNight = stop > 1440 && m.min < stop - 1440 && t >= start;
  if (t >= start && (inTonight || inLastNight)) return { state: 'now', startsMin: from, lastNight };
  if (lastNight && m.day > lastNight) return { state: 'off' };
  return { state: 'later', startsMin: from, lastNight, tonight: t + (from - m.min) * 6e4 >= start && m.min < from };
}

/**
 * PTV notices for one line ('train:Upfield'), in force now or coming up, on-now first. Station-only notices (a lift,
 * a car park) are left out. lines: lines-vic.json's lines, to name the stretch. -> [{ x, s, from, to }] where from/to
 * are station names (equal for one station), or null when the line is not in lines-vic.json.
 */
export function lineNotices(items, key, lines = {}, now = new Date()) {
  return (items || []).filter((x) => x.lines?.includes(key) && x.kind !== 'station')
    .map((x) => {
      const s = status(x, now), sp = Object.entries(x.spans || {}).find(([l]) => `train:${l}` === key) || Object.entries(x.spans || {})[0];
      const st = sp && lines[sp[0]]?.stations;
      return { x, s, from: st?.[sp[1].a]?.[1] ?? null, to: st?.[sp[1].b]?.[1] ?? null };
    })
    .filter((o) => o.s.state !== 'off')
    .sort((a, b) => (a.s.state === 'now' ? 0 : 1) - (b.s.state === 'now' ? 0 : 1) || (Date.parse(a.x.start) || 0) - (Date.parse(b.x.start) || 0));
}
