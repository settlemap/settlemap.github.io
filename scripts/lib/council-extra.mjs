// Parsers for the council-level open data shown on council and suburb pages: Homes Victoria median rents by
// council, EPA's local government waste data, a council news RSS feed, and council open-data places.
import { councilKey } from '../../public/lib/council-key.js';

// Homes Victoria shortens a few council names to fit its column.
const ALIAS = { "mornington penin'a": 'Mornington Peninsula' };
export const lgaKey = (name) => councilKey(ALIAS[String(name || '').trim().toLowerCase()] || name);

const TYPES = { '1 bedroom flat': 'f1', '2 bedroom flat': 'f2', '3 bedroom flat': 'f3', '2 bedroom house': 'h2', '3 bedroom house': 'h3', '4 bedroom house': 'h4', 'All properties': 'all' };
const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * sheets: { sheetName: rows (arrays) } from the "Quarterly median rents by LGA" workbook. Each sheet has the
 * quarter in row 1 and Count/Median in row 2, both repeated per quarter; council names sit in column 1.
 * Returns the newest quarter's median and count per council and property type, and the median a year before.
 */
export function lgaRents(sheets) {
  const councils = {}, state = {}; let period = null;
  for (const [sheet, rows] of Object.entries(sheets)) {
    const t = TYPES[sheet.trim()]; if (!t || !rows?.length) continue;
    const head = rows.findIndex((r) => r?.includes('Median'));
    if (head < 1) continue;
    const kinds = rows[head], last = kinds.lastIndexOf('Median');
    if (last < 1) continue;
    period ||= String(rows[head - 1][last] || '').trim() || null;
    for (const r of rows.slice(head + 1)) {
      const name = String(r?.[1] ?? '').trim();
      if (!name || /group total|^metro$|^non-metro$/i.test(name)) continue;
      const v = { now: n(r[last]), count: n(r[last - 1]), ago: n(r[last - 8]) };
      if (v.now == null) continue;
      if (/^victoria$/i.test(name)) { state[t] ||= v; continue; }
      (councils[lgaKey(name)] ||= { name })[t] = v;
    }
  }
  return { period, councils, state };
}

/**
 * rows: the "All properties" sheet of Homes Victoria's "Affordable rental dwellings by LGA" workbook: quarter
 * in row 1, Affordable/Percent pairs in row 2, council names in column 0, Victoria as the first "Table Total".
 * Returns the newest quarter's share of new lettings affordable to lower-income households, and a year before.
 */
export function lgaAffordable(rows) {
  const head = rows.findIndex((r) => r?.includes('Percent'));
  if (head < 1) return null;
  const last = rows[head].lastIndexOf('Percent'), period = String(rows[head - 1][last] || '').trim() || null;
  const pc = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1000) / 10 : null);
  const councils = {}; let state = null;
  for (const r of rows.slice(head + 1)) {
    const name = String(r?.[0] ?? '').trim(); if (!name || /^(metro|non-metro)$/i.test(name)) continue;
    const v = { pct: pc(r[last]), n: n(r[last - 1]), ago: pc(r[last - 8]) };
    if (v.pct == null) continue;
    if (/table total/i.test(name)) { state ||= v; continue; }
    councils[lgaKey(name)] = v;
  }
  return { period, councils, state };
}

const div = (r) => {
  const g = n(r.garbage_collected_total_tonnes), rc = n(r.kerbside_recycling_total_collected_tonnes) || 0,
    o = n(r.kerbside_organics_collected_tonnes) || 0, gl = n(r.kerbside_glass_total_collected_tonnes) || 0;
  if (g == null) return null;
  const all = g + rc + o + gl;
  return all ? Math.round(((rc + o + gl) / all) * 1000) / 10 : null;
};

/**
 * rows: objects from EPA's "Victorian local government waste data" sheet (one per council per financial
 * year). Returns, for the newest year, each council's bin frequencies, kerbside rubbish per person and the
 * share of kerbside waste sent to recycling, organics or glass instead of landfill, with the same share five
 * years earlier and Victoria's totals.
 */
export function wasteByCouncil(rows) {
  const years = [...new Set(rows.map((r) => r.financial_year).filter(Boolean))].sort();
  const fy = years.at(-1); if (!fy) return null;
  const back = years[years.length - 6] || null;
  const pop = (r) => n(r.Population ?? r.population);
  const ago = Object.fromEntries(rows.filter((r) => r.financial_year === back).map((r) => [councilKey(r.council), div(r)]));
  const councils = {}, tot = { pop: 0, g: 0, rc: 0, o: 0, gl: 0 };
  for (const r of rows.filter((x) => x.financial_year === fy)) {
    const p = pop(r), g = n(r.garbage_collected_total_tonnes);
    if (p && g != null) { tot.pop += p; tot.g += g; tot.rc += n(r.kerbside_recycling_total_collected_tonnes) || 0; tot.o += n(r.kerbside_organics_collected_tonnes) || 0; tot.gl += n(r.kerbside_glass_total_collected_tonnes) || 0; }
    councils[councilKey(r.council)] = {
      name: String(r.council).trim(),
      freq: { waste: r.garbage_service_frequency || null, recycle: r.kerbside_recycling_service_frequency || null,
        organics: n(r.kerbside_organics_premises_residential) ? r.kerbside_organics_bin_frequency || null : null,
        glass: n(r.premises_with_kerbside_glass_service_residential) ? r.kerbside_glass_service_frequency || null : null },
      fogo: r.kerbside_organics_fogo_included === 'Yes',
      kg: p && g != null ? Math.round((g * 1000) / p) : null,
      diverted: div(r), divertedAgo: ago[councilKey(r.council)] ?? null,
    };
  }
  const all = tot.g + tot.rc + tot.o + tot.gl;
  return { fy, back, councils, state: { kg: tot.pop ? Math.round((tot.g * 1000) / tot.pop) : null, diverted: all ? Math.round(((tot.rc + tot.o + tot.gl) / all) * 1000) / 10 : null } };
}

const ent = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '')
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&quot;/g, '"').replace(/&apos;|&#039;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/** Headlines only (title, link, date) from an RSS 2.0 feed, newest first; links must stay on `origin`. */
export function rssHeadlines(xml, origin, max = 8) {
  const out = [];
  for (const m of String(xml).matchAll(/<item\b[\s\S]*?<\/item>/g)) {
    const tag = (t) => ent(m[0].match(new RegExp(`<${t}\\b[^>]*>([\\s\\S]*?)</${t}>`))?.[1]);
    const title = tag('title'), link = tag('link'), d = Date.parse(tag('pubDate'));
    if (!title || !link?.startsWith(origin)) continue;
    out.push({ title, link, date: Number.isFinite(d) ? new Date(d).toISOString() : null });
  }
  return out.sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, max);
}

const pt = (r) => {
  const g = r.geo_point_2d; const la = n(g?.lat), lo = n(g?.lon);
  return la == null || lo == null ? null : [Math.round(la * 1e5) / 1e5, Math.round(lo * 1e5) / 1e5];
};
const title = (s) => String(s || '').trim().toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** Council open-data places, each { name, addr, suburb, at }, from Opendatasoft records. */
export const places = {
  caseyDogs: (rs) => rs.filter((r) => /existing/i.test(r.status || '')).map((r) => ({ name: String(r.reserve || '').trim(), addr: String(r.address || '').trim(), suburb: title(r.suburb), at: pt(r) })).filter((x) => x.name && x.at),
  caseyLibraries: (rs) => rs.map((r) => ({ name: String(r.name || '').trim(), addr: [r.streetno, r.postcode].filter(Boolean).join(' '), suburb: '', at: pt(r), hours: /^https:\/\//.test(r.openinghrs || '') ? r.openinghrs : null })).filter((x) => x.name && x.at),
  ballaratDogs: (rs) => rs.map((r) => ({ name: String(r.site || '').trim(), addr: String(r.location || '').trim(), suburb: title(String(r.location || '').match(/,\s*([A-Za-z ]+?),?\s+VIC/i)?.[1]), at: pt(r) })).filter((x) => x.name && x.at),
  caseyKinders: (rs) => rs.map((r) => ({ name: String(r.name || '').trim(), addr: String(r.streetno || '').trim(), suburb: title(r.suburb), at: pt(r) })).filter((x) => x.name && x.at),
  // Ballarat's list also carries closed centres (active "False").
  ballaratEarly: (rs) => rs.filter((r) => String(r.active) === 'True').map((r) => ({ name: String(r.name || '').trim(), addr: String(r.address || '').trim(), suburb: title(r.suburb), at: pt(r) || (Number.isFinite(r.latitude) && Number.isFinite(r.longitude) ? [Math.round(r.latitude * 1e5) / 1e5, Math.round(r.longitude * 1e5) / 1e5] : null) })).filter((x) => x.name && x.at),
  // Public playgrounds only: the register also lists child-care and pre-school play equipment behind fences.
  ballaratPlay: (rs) => rs.filter((r) => r.type === 'PG-Playground' && r.maintain === 'City of Ballarat').map((r) => ({ name: String(r.name || '').trim(), addr: '', suburb: title(r.area), at: pt(r) })).filter((x) => x.name && x.at),
};
