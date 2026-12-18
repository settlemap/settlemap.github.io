// Shared wildlife logic: which group a reader would put an animal in, and the per-suburb files the page reads.

// By GBIF class (or phylum for the soft-bodied animals).
export const groupOf = (sp) => {
  const c = sp.class, p = sp.phylum;
  if (c === 'Aves') return 'birds';
  if (c === 'Mammalia') return 'mammals';
  if (['Squamata', 'Testudines', 'Crocodylia', 'Reptilia'].includes(c)) return 'reptiles';
  if (c === 'Amphibia') return 'frogs';
  // GBIF files many fish by order with no class: any other backboned animal that is not a sea squirt is a fish.
  if (p === 'Chordata' && c !== 'Ascidiacea') return 'fish';
  if (c === 'Insecta') return 'insects';
  if (c === 'Arachnida') return 'spiders';
  if (['Mollusca', 'Echinodermata', 'Cnidaria', 'Porifera', 'Bryozoa'].includes(p) || ['Malacostraca', 'Maxillopoda', 'Ascidiacea'].includes(c)) return 'sea';
  return 'other';
};

export const GROUPS = ['birds', 'mammals', 'reptiles', 'frogs', 'fish', 'sea', 'insects', 'spiders'];

// One small file per suburb with the names filled in, so a page loads a few kilobytes, not the whole state.
// Each animal: [scientific, english, chinese, group, records, gbif key], grouped in GROUPS order, busiest first.
export function splitWildlife(all) {
  const out = {};
  for (const [id, s] of Object.entries(all.suburbs || {})) {
    const rows = [...(s.v || []), ...(s.o || [])].map(([k, n]) => {
      const sp = all.species[k];
      return sp ? [sp[0], sp[1] || '', sp[2] && sp[2] !== sp[0] ? sp[2] : '', sp[3], n, Number(k)] : null;
    }).filter(Boolean);
    if (!rows.length) continue;
    rows.sort((a, b) => GROUPS.indexOf(a[3]) - GROUPS.indexOf(b[3]) || b[4] - a[4]);
    out[id] = { updated: all.updated, years: all.years, radiusKm: all.radiusKm, n: s.n, m: s.m, a: rows };
  }
  return out;
}

// The home map's wildlife list: every suburb with animals, most kinds first.
// Each row: [id, name, lat, lon, kinds listed, records, [english, chinese] of its three busiest animals,
// { group: records of the animals listed in it }] (the last one weights the home map's heat layer by group).
export function wildlifeIndex(all) {
  const split = splitWildlife(all);
  return Object.entries(split).filter(([id]) => all.suburbs[id]?.c).map(([id, d]) => {
    const s = all.suburbs[id], top = [...d.a].sort((a, b) => b[4] - a[4]).slice(0, 3);
    const g = {}, gk = {}; for (const r of d.a) { g[r[3]] = (g[r[3]] || 0) + r[4]; gk[r[3]] = (gk[r[3]] || 0) + 1; }
    // [8] records by month (all animals), [9] kinds by group: so the home list can follow the group and month picked.
    return [id, s.name, s.c[0], s.c[1], d.a.length, d.n, top.map((r) => [r[1] || r[0], r[2] || r[1] || r[0]]), g, d.m || [], gk];
  }).sort((a, b) => b[4] - a[4] || b[5] - a[5]);
}

// Datasets with records here under CC0 or CC BY. Left out: eBird (4fa7b334-…), and datasets licensed for
// non-commercial use only (Birda, Happywhale, airborne eDNA). iNaturalist stays: each record carries its own
// licence, and only the CC0 and CC BY ones pass the licence filter.
export const DATASETS = {
  '37beb6ea-e591-41e3-b781-e384250dc42c': 'Victorian Biodiversity Atlas (DEECA)',
  '50c9509d-22c7-4a22-a47d-8c48425ef4a7': 'iNaturalist observations (CC0 and CC BY only)',
  '7ebef267-9d72-4c21-a276-cc84281a8590': 'NatureMapr',
  '0645ccdb-e001-4ab0-9729-51f1755e007e': 'NSW BioNet Atlas (border areas)',
  'dcdc214a-e8ec-467b-b5ed-c6b5e4993527': 'Wildlife monitoring after the 2019–20 fires (VIC–NSW border)',
  '39905320-6c8a-11de-8226-b8a03c50a862': 'Museums Victoria',
  '0c74050a-13f8-4206-bd29-8c464a441def': 'Wombat burrow vertebrate surveys',
  '040c5662-da76-4782-a48e-cdea1892d14c': 'International Barcode of Life',
  '19729f12-88c3-4e56-a84f-b42a5cf052ad': 'Australian Wildlife Conservancy surveys',
  '17c7ded5-a12d-4686-968b-159ce38dd8f4': 'TurtleSAT',
  'dce8feb0-6c89-11de-8225-b8a03c50a862': 'Australian Museum',
  '84a649ce-ff81-420d-9c41-aa1de59e3766': 'ALA species sightings',
  'be1da29a-e222-495a-8b61-acdb156b445e': 'North East Dung Beetle Project',
  '5c88c333-373d-46bb-8e22-5a2f50913ed0': 'Australian Platypus Conservancy',
  'cf98a92d-c4a3-48c5-91f9-369c2a2b5d2d': 'Glenelg-Hopkins Soundscape Project: frog calls',
  '0cee7be4-7a49-47d6-812c-c52f435ef785': 'Echidna-CSI',
  '0ceb2c40-4134-482f-9d19-15560e3f1a97': 'Geelong Field Naturalists Club',
  '0debafd0-6c8a-11de-8225-b8a03c50a862': 'Australian National Wildlife Collection',
  '05326b55-3d88-4726-8f12-9158594e81d9': 'Superb Parrot Monitoring',
  '18c93d12-34fb-4d3f-903c-b77215a1dcc9': 'Australian National Fish Collection',
  'd51f93a6-a5b7-4025-83a9-3f7b8525755a': 'Australian National Fish Collection',
  '3410af95-8fc6-4122-876d-d2ce503910ca': 'Great Eggcase Hunt',
  'edb501e5-93b6-45b2-b2be-b4705587a78b': 'Melbourne Water Frog Census',
  'd3ef9f19-0b22-4949-b7f5-0a8c030f8525': 'Fish and invertebrate day–night surveys',
  'a70b17b0-7961-4b39-8c5a-f07aa9769cbd': 'Fat-tailed Dunnart observations',
  'f8f683a8-ab6c-4c4b-a6ec-53b23d5404d0': 'Reef Life Survey: cryptic fish',
  '38f06820-08c5-42b2-94f6-47cc3e83a54a': 'Reef Life Survey: reef fish',
  'beed1b50-8c73-11dc-aaed-b8a03c50a862': 'Australian National Insect Collection',
};
export const DATASET_KEYS = Object.keys(DATASETS);

// One row per species for the home map's species search and card:
// [gbifKey, sci, en, zh, group, vicRecords, months12 | 0, [[suburbId, records] x up to 5]].
// vicRecords and months come from the statewide count when there is one (wildlife-months-vic.json), otherwise
// from the suburb lists, which overlap, so that fallback is a rough guide only. Most-recorded first.
// Neighbouring suburbs share most of their 3 km circles, so the top few would all be one town: keep a suburb only
// when its centre is at least gapKm from every one already kept.
function spread(rows, suburbs, n, gapKm = 8) {
  const kept = [];
  const far = (a, b) => { if (!a || !b) return true; const dy = (a[0] - b[0]) * 110.57, dx = (a[1] - b[1]) * 111.32 * Math.cos((a[0] * Math.PI) / 180); return Math.hypot(dx, dy) >= gapKm; };
  for (const r of rows) { if (kept.length >= n) break; if (kept.every((k) => far(suburbs[k[0]]?.c, suburbs[r[0]]?.c))) kept.push(r); }
  return kept;
}
export function speciesIndex(all, months = {}) {
  const tops = new Map();
  for (const [id, s] of Object.entries(all.suburbs || {})) {
    for (const [k, n] of [...(s.v || []), ...(s.o || [])]) {
      if (!all.species[k]) continue;
      if (!tops.has(k)) tops.set(k, []);
      tops.get(k).push([id, n]);
    }
  }
  const rows = Object.entries(all.species).map(([k, [sci, en, zh, group]]) => {
    const t = (tops.get(+k) || tops.get(k) || []).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    const mo = months[k];
    const total = mo ? mo[0] : t.reduce((a, [, n]) => a + n, 0);
    return [+k, sci, en, zh && zh !== sci ? zh : '', group, total, mo && mo[0] ? mo[1] : 0, spread(t, all.suburbs, 5)];
  });
  return rows.sort((a, b) => b[5] - a[5] || a[0] - b[0]);
}

// Victoria's coastline as points: the state outline south of 37.45°S. North of that the outline is the Murray
// and the straight borders with NSW and SA, which are inland.
export function vicCoast(states) {
  const vic = states?.features?.find((f) => f.properties?.st === 'VIC');
  if (!vic) return [];
  const polys = vic.geometry.type === 'Polygon' ? [vic.geometry.coordinates] : vic.geometry.coordinates;
  return polys.flatMap((p) => p[0]).filter(([, lat]) => lat < -37.45).map(([lon, lat]) => [lat, lon]);
}
const kmBetween = (a, b) => Math.hypot((a[0] - b[0]) * 110.57, (a[1] - b[1]) * 111.32 * Math.cos((a[0] * Math.PI) / 180));
export const coastKm = (pt, coast) => (coast.length ? Math.min(...coast.map((c) => kmBetween(pt, c))) : Infinity);

// Species that live only in the sea (GBIF species profiles) cannot be recorded far inland: such records are
// errors upstream (a misfiled code, say). Drop them from suburbs whose centre is more than maxKm from the coast,
// and drop the statewide month count for those species, since it would include the same errors.
export function dropInlandMarine(all, months, marine, coast, maxKm = 10) {
  const sea = new Set((marine || []).map(String));
  if (!sea.size || !coast.length) return { all, months };
  const suburbs = {};
  for (const [id, s] of Object.entries(all.suburbs || {})) {
    const inland = s.c && coastKm(s.c, coast) > maxKm;
    const keep = ([k]) => !(inland && sea.has(String(k)));
    suburbs[id] = { ...s, v: (s.v || []).filter(keep), o: (s.o || []).filter(keep) };
  }
  const mo = { ...months };
  for (const k of sea) delete mo[k];
  return { all: { ...all, suburbs }, months: mo };
}

// Photo licences the site can show: public domain, CC0, CC BY and CC BY-SA. Never NC or ND.
export function okLicence(s) {
  const t = String(s || '').toLowerCase();
  if (!t || /\bnc\b|non-?commercial|\bnd\b|no-?deriv/.test(t)) return false;
  return /^(public domain|pd\b|cc0|cc[- ]by(-sa)?[- ]\d)/.test(t) || t === 'cc by' || t === 'cc by-sa';
}
// Commons metadata comes as HTML: keep the words.
export const plainText = (h) => String(h || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
