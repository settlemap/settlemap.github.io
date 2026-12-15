// Residents' reports for a suburb: fixed choices only (plus an optional note that waits for review), so they add
// up into "17 of 23 residents say...". Shared by the Worker that stores them and by the tests.
const YN = ['yes', 'no', 'unsure'];
// life: the six questions on every suburb page. noise: aircraft noise next to what the planning map says.
export const TOPICS = {
  life: { nightWalk: YN, quiet: YN, noHooning: YN, noFlooding: YN, transit: YN, parking: YN },
  noise: { level: ['more', 'same', 'less'], often: ['daily', 'weekly', 'rarely'], night: ['yes', 'no'] },
};
export const YEARS = ['lt1', '1to5', 'gt5'];
export const MIN_SHOWN = 10; // fewer reports than this and the summary stays hidden, so one or two people can't speak for a suburb
const NOTE_MAX = 500;

/** A clean report, or { error }. suburb is a slug from the site's own suburb list. */
export function clean(b, suburbs) {
  if (!b || typeof b !== 'object') return { error: 'bad body' };
  if (b.hp) return { error: 'spam' }; // hidden field people never see
  if (!(b.ms >= 4000)) return { error: 'too fast' }; // sent within seconds of opening the form
  if (typeof b.suburb !== 'string' || !suburbs.has(b.suburb)) return { error: 'suburb' };
  const q = TOPICS[b.topic];
  if (!q) return { error: 'topic' };
  const answers = {};
  for (const [k, opts] of Object.entries(q)) { if (!opts.includes(b.answers?.[k])) return { error: `answer ${k}` }; answers[k] = b.answers[k]; }
  if (!YEARS.includes(b.years)) return { error: 'years' };
  const note = typeof b.note === 'string' ? b.note.replace(/\s+/g, ' ').trim().slice(0, NOTE_MAX) : '';
  // Notes are shown without contact details: links, emails and phone numbers are refused, not cut out.
  if (/https?:|www\.|@|\d[\d\s-]{7,}\d/.test(note)) return { error: 'note' };
  return { suburb: b.suburb, topic: b.topic, answers, years: b.years, note };
}

/** Counts per question from rows [{ answers }], or null when fewer than MIN_SHOWN. */
export function summarise(rows) {
  if (!rows || rows.length < MIN_SHOWN) return rows?.length ? { n: rows.length, hidden: true } : null;
  const out = { n: rows.length, q: {} };
  for (const r of rows) for (const [k, v] of Object.entries(r.answers)) { out.q[k] ||= {}; out.q[k][v] = (out.q[k][v] || 0) + 1; }
  return out;
}
