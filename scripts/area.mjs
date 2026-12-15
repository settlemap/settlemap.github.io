// Per-suburb area shares from Vicmap layers (CC BY 4.0), to data/area-vic.json { name_lower: {...} }:
// public open space (VEAC metropolitan open space inventory: metro Melbourne only) and the share of the suburb
// within 200 m of a freeway, a highway/arterial road or an open railway (Vicmap Transport). Monthly.
import { readFile, writeFile } from 'node:fs/promises';
import { samplePoints, gridIndex, shareNear, shareInside, nearestLine } from './lib/area.mjs';
import { atLeast } from './lib/guard.mjs';

const UA = { 'User-Agent': 'SettleMap/1.0 (+https://safemapaustralia.github.io)' };
const WFS = 'https://opendata.maps.vic.gov.au/geoserver/wfs?service=WFS&version=2.0.0&request=GetFeature&outputFormat=application/json';

/** Every feature of a layer, 5000 a page. */
async function layer(type, props, cql, sort) {
  const out = [];
  for (let start = 0; ; start += 5000) {
    const u = `${WFS}&typeNames=open-data-platform:${type}&propertyName=geom,${props}&sortBy=${sort}&count=5000&startIndex=${start}` + (cql ? `&CQL_FILTER=${encodeURIComponent(cql)}` : '');
    const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(300e3) });
    if (!r.ok) throw new Error(`${type} ${r.status}`);
    const page = (await r.json()).features;
    out.push(...page.filter((f) => f.geometry));
    if (page.length < 5000) return out;
  }
}
const title = (s) => (s || '').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

const [open, roads, rail] = await Promise.all([
  layer('veac_metro_open_space', 'os_group,dominant_lga_name', "os_group <> 'Services and utilities area'", 'os_id'),
  layer('tr_road', 'ezi_road_name_label,class_code', "class_code IN (0,1,2) AND road_status = 'O'", 'ufi'),
  // Open (physical_condition 3) surface railway; tunnels, sidings, yards and tramways left out.
  layer('tr_rail', 'name', "physical_condition = '3' AND feature_type_code IN ('railway','bridge_rail_o')", 'ufi'),
]);
const lines = (list) => list.map((f) => ({ geometry: f.geometry, name: title(f.properties.ezi_road_name_label || f.properties.name) }));
const freeway = gridIndex(lines(roads.filter((f) => f.properties.class_code === 0)));
// Ramps carry names like "Citylink Out - Kings Ramp Off": name the freeway itself.
const freewayNamed = gridIndex(lines(roads.filter((f) => f.properties.class_code === 0 && !/ramp| - /i.test(f.properties.ezi_road_name_label || ''))));
const main = gridIndex(lines(roads.filter((f) => f.properties.class_code > 0)));
const trains = gridIndex(lines(rail));
const parks = gridIndex(open.map((f) => ({ geometry: f.geometry })));
// The inventory covers metropolitan Melbourne's councils only: elsewhere the share is unknown, not zero.
const metro = new Set(open.map((f) => f.properties.dominant_lga_name));
const civic = JSON.parse(await readFile(new URL('../data/civic-vic.json', import.meta.url), 'utf8').catch(() => '{}'));
const lgaOf = (slug) => civic[`vic/${slug}`]?.civic?.council;

const geo = JSON.parse(await readFile(new URL('../data/areas.geojson', import.meta.url), 'utf8'));
const out = {};
for (const f of geo.features.filter((f) => f.properties.st === 'VIC' && f.geometry)) {
  const pts = samplePoints(f.geometry), name = f.properties.n.toLowerCase();
  if (!pts.length) continue;
  const c = pts[Math.floor(pts.length / 2)];
  const slug = name.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const lga = String(lgaOf(slug) || '').toUpperCase().replace(/ (CITY|SHIRE|RURAL CITY|BOROUGH)$/, '');
  const inventoryLga = { 'MERRI-BEK': 'MORELAND', 'MORNINGTON PENINSULA': 'MORNINGTON' }[lga] || lga; // the inventory predates renames
  out[name] = {
    points: pts.length,
    noise: { freewayShare: shareNear(pts, freeway, 200), mainRoadShare: shareNear(pts, main, 200), railShare: shareNear(pts, trains, 200), nearestFreeway: nearestLine(c, freewayNamed, 5000) },
    openSpace: metro.has(inventoryLga) ? shareInside(pts, parks) : null,
  };
}
atLeast('area suburbs', Object.keys(out).length, 1000);
await writeFile(new URL('../data/area-vic.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), ...out }));
console.log(`area: ${Object.keys(out).length} suburbs; ${Object.values(out).filter((x) => x.openSpace != null).length} with open space; ${open.length} spaces, ${roads.length} roads, ${rail.length} rail`);
