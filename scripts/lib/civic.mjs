// Council, ward and state electorates at a suburb's centre, from Vicmap admin boundaries (CC BY 4.0).

// "DAREBIN CITY" -> "Darebin City"; keeps "Mc" names and hyphens readable.
export const titleCase = (s) => String(s || '').toLowerCase().replace(/(^|[\s\-'(])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\bMc([a-z])/g, (m, c) => `Mc${c.toUpperCase()}`);

/** lga, district (assembly feature props) and ward props, any of them possibly null. */
export function civicAnswer(lga, assembly, ward) {
  if (!lga && !assembly) return null;
  return {
    council: lga ? titleCase(lga.lga_official_name || lga.lga_name) : null,
    ward: ward?.ward_name ? titleCase(ward.ward_name) : null,
    stateDistrict: assembly?.district ? titleCase(assembly.district) : null,
    stateRegion: assembly?.region ? titleCase(assembly.region) : null,
    boundaries: { ward: 2024, state: 2022 }, // the boundary editions used
    source: 'vicmap-admin',
  };
}
