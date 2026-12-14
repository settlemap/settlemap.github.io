// When the update jobs may slow down. Pure, so tests/schedule.test.mjs can check it.
// Australia sleeps at roughly the same time: 1am–6am in Sydney is 10pm/11pm–3am/4am in Perth. In that window
// newsrooms publish little and roads are quiet, so the news-like feeds stretch their interval (night = factor)
// and save free-tier quota. Emergencies, weather warnings and quakes never slow down. Friday and Saturday
// nights keep roads at full speed: late-night crashes and drink-driving peak then (BITRE, BOCSAR).
export function nightFactor(kind, now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', hour: 'numeric', hourCycle: 'h23', weekday: 'short' })
    .formatToParts(now).map((x) => [x.type, x.value]));
  const h = +p.hour, night = h >= 1 && h < 6;
  if (!night || kind === 'urgent') return 1;
  if (kind === 'roads') return p.weekday === 'Sat' || p.weekday === 'Sun' ? 1 : 2; // Sat/Sun 1–6am = Fri/Sat nights
  return 4; // 'news'
}

/**
 * Whether a script must rerun because what produced its data changed, not because time passed.
 * runs._code holds each script's last code fingerprint, runs._tag its last rerun tag (both updated
 * by the caller after a successful run). A first sighting only records the fingerprint, so adopting
 * this rule does not rerun every job at once; a tag in `rerun` forces exactly one rerun.
 */
export function codeDue(runs, script, hash, rerun = {}) {
  runs._code ??= {}; runs._tag ??= {};
  if (rerun[script] && runs._tag[script] !== rerun[script]) return true;
  const was = runs._code[script];
  if (!was) { runs._code[script] = hash; return false; }
  return was !== hash;
}
