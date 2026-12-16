// One key for a council name however it is written: "City of Greater Geelong" (VGCCC) and
// "Greater Geelong City" (Vicmap) both become "greater geelong"; hyphens count as spaces ("Colac-Otway").
export const councilKey = (s) => String(s || '').toLowerCase().replace(/\b(rural city|city|shire|borough) of\b/g, '')
  .replace(/\b(rural city|city|shire|borough|council)\b/g, '').replace(/moreland/g, 'merri bek').replace(/[^a-z]+/g, ' ').trim();
