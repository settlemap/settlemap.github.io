// Translates headlines once, on the server, so every browser shows them in the reader's language
// (the browser's own Translator API only exists in desktop Chrome).
// Reads the titles in media.json, news.json, incidents.json and roads.json, and keeps data/translations.json:
//   { "zh|<original title>": "<Chinese>", "en|<original title>": "<English>" }
// Chinese mode wants every title not already in Chinese; English mode wants every title not in English.
// Only titles still on the site are kept, newest first, so the file stays small.
//
// Provider, picked by which key is set (all have a free tier):
//   AZURE_TRANSLATOR_KEY (+ AZURE_TRANSLATOR_REGION)  Microsoft Translator, 2M characters a month free
//   DEEPL_KEY                                          DeepL API Free, 500k characters a month
//   GOOGLE_TRANSLATE_KEY                               Google Cloud Translation, 500k characters a month
//   none                                               MyMemory public API (small daily quota; MYMEMORY_EMAIL raises it)
// TRANSLATE_BUDGET caps the characters sent per run.
import { readFile, writeFile } from 'node:fs/promises';

const data = (f) => new URL(`../data/${f}`, import.meta.url);
const load = (f) => readFile(data(f), 'utf8').then(JSON.parse, () => null);

const env = process.env;
const PROVIDER = env.AZURE_TRANSLATOR_KEY ? 'azure' : env.DEEPL_KEY ? 'deepl' : env.GOOGLE_TRANSLATE_KEY ? 'google' : 'mymemory';
const BUDGET = Number(env.TRANSLATE_BUDGET) || (PROVIDER === 'mymemory' ? (env.MYMEMORY_EMAIL ? 20000 : 4000) : 60000);

// Language of a title. Feeds give it for media; everything else is English unless it is written in CJK.
const langOf = (x) => (x.lang || (/[一-鿿]/.test(x.title) ? 'zh' : 'en')).split('-')[0];

export function wanted(items) {
  const out = [];
  for (const x of items) {
    if (!x?.title || x.verbatim) continue; // the publisher's terms don't allow changing it
    const from = langOf(x);
    if (from !== 'zh') out.push({ key: `zh|${x.title}`, text: x.title, from, to: 'zh' });
    if (from !== 'en') out.push({ key: `en|${x.title}`, text: x.title, from, to: 'en' });
  }
  return out;
}

const TARGET = {
  azure: { zh: 'zh-Hans', en: 'en' }, deepl: { zh: 'ZH-HANS', en: 'EN-GB' }, google: { zh: 'zh-CN', en: 'en' }, mymemory: { zh: 'zh-CN', en: 'en-GB' },
};

// Translates a batch that shares one source and target language; returns strings in the same order.
async function translate(batch, from, to) {
  const target = TARGET[PROVIDER][to];
  const post = async (url, opts) => {
    const r = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(30000), ...opts });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  };
  if (PROVIDER === 'azure') {
    const d = await post(`https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&to=${target}`, {
      headers: { 'Ocp-Apim-Subscription-Key': env.AZURE_TRANSLATOR_KEY, ...(env.AZURE_TRANSLATOR_REGION && { 'Ocp-Apim-Subscription-Region': env.AZURE_TRANSLATOR_REGION }), 'Content-Type': 'application/json' },
      body: JSON.stringify(batch.map((Text) => ({ Text }))),
    });
    return d.map((x) => x.translations?.[0]?.text || '');
  }
  if (PROVIDER === 'deepl') {
    const body = new URLSearchParams([['target_lang', target], ...batch.map((t) => ['text', t])]);
    const d = await post('https://api-free.deepl.com/v2/translate', { headers: { Authorization: `DeepL-Auth-Key ${env.DEEPL_KEY}` }, body });
    return d.translations.map((x) => x.text);
  }
  if (PROVIDER === 'google') {
    const d = await post('https://translation.googleapis.com/language/translate/v2', {
      // The key in a header, not the URL, so it can never end up in a logged URL.
      headers: { 'Content-Type': 'application/json', 'X-goog-api-key': env.GOOGLE_TRANSLATE_KEY }, body: JSON.stringify({ q: batch, target, format: 'text' }),
    });
    return d.data.translations.map((x) => x.translatedText);
  }
  // MyMemory: one text per request.
  const out = [];
  for (const q of batch) {
    const u = new URL('https://api.mymemory.translated.net/get');
    u.searchParams.set('q', q); u.searchParams.set('langpair', `${from}|${target}`);
    if (env.MYMEMORY_EMAIL) u.searchParams.set('de', env.MYMEMORY_EMAIL);
    const r = await fetch(u, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const d = await r.json();
    // Over quota MyMemory still answers 200, with a warning in place of the translation.
    if (d.responseStatus !== 200 || /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(d.responseData?.translatedText || '')) throw new Error(`quota: ${d.responseDetails || d.responseStatus}`);
    out.push(d.responseData.translatedText);
  }
  return out;
}

async function main() {
  const media = await load('media.json'), news = await load('news.json'), inc = await load('incidents.json'), roads = await load('roads.json');
  // What readers see first gets the budget first: news (newest first), then live incidents, the archive and roads.
  const newest = (list) => [...list].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const items = [...newest([...(media?.items || []), ...(news?.items || [])]), ...(news?.live || []), ...newest(inc?.items || []), ...(roads?.items || [])];
  const want = wanted(items);
  const old = (await load('translations.json')) || {};
  const keep = Object.fromEntries(want.filter((w) => old[w.key]).map((w) => [w.key, old[w.key]]));
  const todo = [...new Map(want.filter((w) => !keep[w.key]).map((w) => [w.key, w])).values()];

  let sent = 0, done = 0, error = '';
  // Group by language pair, then send in batches of 25 until the budget runs out.
  const groups = new Map();
  for (const w of todo) { const k = `${w.from}>${w.to}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(w); }
  outer: for (const [, list] of groups) {
    for (let i = 0; i < list.length; i += 25) {
      const batch = [];
      for (const w of list.slice(i, i + 25)) { if (sent + w.text.length > BUDGET) break; batch.push(w); sent += w.text.length; }
      if (!batch.length) break outer;
      try {
        const res = await translate(batch.map((w) => w.text), batch[0].from, batch[0].to);
        batch.forEach((w, j) => { if (res[j] && res[j] !== w.text) { keep[w.key] = res[j]; done++; } });
      } catch (e) { error = e.message; break outer; }
      if (batch.length < Math.min(25, list.length - i)) break outer;
    }
  }
  await writeFile(data('translations.json'), JSON.stringify(keep));
  console.log(`translate (${PROVIDER}): ${done} new, ${Object.keys(keep).length} kept, ${todo.length - done} waiting, ${sent} chars${error ? `; stopped: ${error}` : ''}`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
