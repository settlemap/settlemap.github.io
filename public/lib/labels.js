// Pure helpers with no DOM and no app state, so they can be unit-tested (tests/labels.test.mjs).
// Chinese labels for the free text that agencies send (incident kinds, status lines, road impacts).

// Great-circle distance in km between two [lat, lon] points.
export const km = (a, b) => {
  const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
// Exact names from the dictionary; otherwise translate the usual words, so new agency labels still read in Chinese.
export const KIND_WORDS = [
  // Bureau of Meteorology warning names (scripts/warnings.mjs); before the general words below ("storm", "fire").
  [/extreme heatwave/i, '极端热浪'], [/severe heatwave/i, '严重热浪'], [/low[- ]intensity heatwave/i, '低强度热浪'], [/heatwave/i, '热浪'],
  [/severe thunderstorm/i, '强雷暴'], [/thunderstorm/i, '雷暴'], [/severe weather/i, '恶劣天气'], [/fire weather/i, '火险天气'],
  [/tropical cyclone/i, '热带气旋'], [/watch and warning/i, '观察和警告'], [/hurricane force wind/i, '飓风级大风'], [/storm force wind/i, '暴风级大风'], [/gale/i, '大风'],
  [/hazardous surf/i, '危险海浪'], [/sheep graziers?/i, '牧羊防寒'], [/frost/i, '霜冻'], [/tsunami/i, '海啸'], [/earthquake/i, '地震'], [/road weather/i, '道路天气'], [/blizzard/i, '暴风雪'],
  // Road events (Main Roads WA, SA outback roads, VicTraffic).
  [/^hazard$/i, '道路危险'], [/collision/i, '交通事故'], [/^road works?$/i, '道路施工'], [/^special event$/i, '特别活动'], [/^weather$/i, '天气'], [/^vehicle$/i, '车辆'], [/^infrastructure$/i, '设施故障'],
  [/pothole/i, '路面损坏'], [/break ?down|tow away/i, '车辆故障'], [/outback road/i, '内陆道路'], [/animal|livestock/i, '动物上路'], [/public utilities.*$/i, '公用设施抢修'], [/^miscellaneous$/i, '其他'], [/flooding/i, '洪水'],
  [/medical/i, '医疗急救'], [/fire alarm/i, '火警报警'], [/planned event/i, '计划活动'], [/assist other agency/i, '协助其他机构'], [/MVA|road accident|road crash|rescue road trap/i, '交通事故'], [/rescue vehicle into structure/i, '车辆撞入建筑'], [/building damage/i, '建筑受损'], [/strong wind/i, '强风'], [/non structure fire/i, '非建筑火灾'], [/truck fire/i, '卡车火灾'], [/riverine flood/i, '河流洪水'], [/^other( incident)?$/i, '其他'],[/emergency warning/i, '紧急警告'], [/watch (and|&) act/i, '注意并行动'], [/advice/i, '提示'], [/bushfire|bush fire/i, '山火'], [/grass ?fire/i, '草火'],
  [/structure fire|building fire/i, '建筑火灾'], [/vehicle fire|car fire/i, '车辆火灾'], [/burn[- ]?off|planned burn|prescribed burn/i, '计划烧除'], [/smoke/i, '烟雾'], [/flood/i, '洪水'],
  [/storm/i, '风暴'], [/rescue/i, '救援'], [/hazmat|hazardous/i, '危险品'], [/tree down|fallen tree/i, '树木倒塌'], [/alert/i, '警报'], [/fire/i, '火灾'], [/incident/i, '事件'], [/warning/i, '警告']];
// Agency status lines ("Being controlled", "Threat is reduced"): common phrases in Chinese, anything else stays as written.
export const STATUS_ZH = [[/^being controlled$/i, '正在控制'], [/^under control$/i, '已受控'], [/^out of control$/i, '失控'], [/^responding$/i, '正在处置'], [/^going$/i, '仍在燃烧'],
  [/^contained$/i, '已围控'], [/^safe$/i, '已安全'], [/^patrol$/i, '巡查中'], [/^monitoring$/i, '监测中'], [/^threat is reduced$/i, '威胁已降低'], [/^stay informed$/i, '留意最新消息'],
  [/^monitor conditions( as they are changing)?$/i, '留意情况变化'], [/^avoid the area$/i, '避开该区域'], [/^avoid smoke$/i, '避开烟雾'], [/^leave now$/i, '立即撤离'], [/^prepare to leave$/i, '准备撤离'],
  [/^shelter (now|indoors)$/i, '立即就地避险'], [/^not yet controlled$/i, '尚未控制'], [/^request for assistance$/i, '请求协助'], [/^safe to return$/i, '可以返回'], [/^under investigation$/i, '调查中'], [/^minor$/i, '轻微'], [/^patroll?ed$/i, '已巡查'], [/^in progress$/i, '进行中'], [/^warning$/i, '警告'], [/^on scene$/i, '已到场'], [/^complete(d)?$/i, '已结束'], [/^smoke$/i, '有烟雾'], [/^active$/i, '进行中'], [/^not under control$/i, '未受控'], [/^investigating$/i, '调查中'], [/^no delays expected$/i, '预计不会延误'], [/^minor delays?( expected)?$/i, '可能有轻微延误'], [/^(major|significant) delays?( expected)?$/i, '可能严重延误'],
  [/^road open with caution$/i, '可通行，需小心'], [/^road closed$/i, '道路封闭'], [/^all lanes open$/i, '全部车道通行'], [/^4WD under 3 t only, no towing$/i, '仅限 3 吨以下四驱车，不可拖挂'], [/^4WD and heavy vehicles only$/i, '仅限四驱车和重型车'], [/^exercise (extreme )?caution\.?$/i, '务必小心'], [/^reduced to single lane$/i, '缩减为单车道'], [/^(left|right) emergency lane blocked$/i, '应急车道堵塞'], [/^right turning pocket blocked$/i, '右转车道堵塞'],
  [/^no blockage$/i, '不影响通行'], [/^changed conditions$/i, '路况有变'], [/^lanes? closed$/i, '车道封闭'], [/^lane blocked$/i, '车道堵塞'], [/^all directions$/i, '所有方向'], [/^both directions$/i, '双向'],
  [/^northbound$/i, '往北'], [/^southbound$/i, '往南'], [/^eastbound$/i, '往东'], [/^westbound$/i, '往西'], [/^inbound$/i, '进城方向'], [/^outbound$/i, '出城方向'], [/^(\d+) lane\(s\)$/i, '$1 条车道']];

// Incident kind in Chinese by translating the usual words, so new agency labels still read in Chinese.
// null when English words would be left over (better the original than half a translation).
export function zhKind(k) {
  if (!k) return null;
  let out = k; for (const [re, zh] of KIND_WORDS) out = out.replace(re, zh);
  return /[a-z]{3}/i.test(out) ? null : out.replace(/\s+/g, '');
}

// Road impact phrases that follow a pattern. null when it isn't one of them.
export function zhImpact(k) {
  const out = String(k).replace(/^Subject to a ([\d.]+) tonne GVM limit$/, '限重 $1 吨').replace(/^Reduced speed limit \((\d+)km\/h\)$/, '限速 $1 公里');
  return out !== k ? out : null;
}

// A status line in Chinese. Parts joined with " · " are translated one by one; `other` gets a part
// no phrase matched (e.g. the impact dictionary). null when any part stays untranslated.
export function zhStatus(st, other = () => null) {
  if (!st) return null;
  const parts = String(st).split(/\s+·\s+/).map((p) => {
    const hit = STATUS_ZH.find(([re]) => re.test(p.trim()));
    return hit ? p.trim().replace(hit[0], hit[1]) : other(p.trim()) || null;
  });
  return parts.every(Boolean) ? parts.join(' · ') : null;
}

// School year ranges as the state data writes them ("Kindergarten to Year 6", "Prep Year–12", "7–10")
// in Chinese. Returns null when the text is something else, so the page can leave it out.
const YEAR_START = { kindergarten: '学前班', preschool: '幼儿园', 'prep year': '预备班', prep: '预备班', 'early childhood': '幼教' };
const YEAR_SPECIAL = {
  'hospital school': '医院学校', 'intensive english centre': '英语强化中心', 'juvenile justice establishment': '少年司法机构内的学校',
  'medium / high support needs': '特殊教育（中高度支持）', 'nursery school (similar to a pre school)': '幼儿园',
};
function yearPart(s) {
  const k = s.trim().toLowerCase();
  if (YEAR_START[k]) return YEAR_START[k];
  const n = k.match(/^(?:year\s*)?(\d{1,2})$/);
  return n ? Number(n[1]) : null;
}
export function zhYears(y) {
  if (!y) return null;
  const sp = YEAR_SPECIAL[y.trim().toLowerCase()];
  if (sp) return sp;
  const m = y.match(/^(.+?)\s*(?:to|–|-)\s*(.+)$/i);
  if (!m) return null;
  const a = yearPart(m[1]), b = yearPart(m[2]);
  if (a == null || b == null) return null;
  if (typeof a === 'number' && typeof b === 'number') return `${a}–${b} 年级`;
  return `${typeof a === 'number' ? `${a} 年级` : a}到 ${typeof b === 'number' ? `${b} 年级` : b}`;
}

// Statistics periods as the states write them ("Jul 2025 – Jun 2026", "June 2026", "FY 2025-26",
// "2024 Q3 – 2025 Q2") in Chinese. Anything it doesn't recognise is left as it is.
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
// A 12-month period named only by its last month ("June 2026", VIC's "year ending June") as the range
// it covers ("Jul 2025 – Jun 2026"), like the other states. Anything else is returned unchanged.
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function yearTo(p) {
  const m = String(p || '').match(/^([A-Z][a-z]{2,8})\s+(\d{4})$/);
  const n = m && (MONTHS[m[1].slice(0, 4).toLowerCase()] || MONTHS[m[1].slice(0, 3).toLowerCase()]);
  if (!n) return p;
  const y = +m[2], s = n % 12; // the month after the last one, a year earlier
  return `${MON[s]} ${s ? y - 1 : y} – ${MON[n - 1]} ${y}`;
}
export function zhPeriod(p) {
  if (!p) return p;
  return p
    .replace(/\bFY\s*(\d{4})\s*[-–]\s*(\d{2,4})\b/g, '$1–$2 财年')
    .replace(/\b(\d{4})\s*Q([1-4])\b/g, '$1 年第 $2 季度')
    .replace(/\b([A-Z][a-z]{2,8})\s+(\d{4})\b/g, (m, mon, y) => { const n = MONTHS[mon.slice(0, 4).toLowerCase()] || MONTHS[mon.slice(0, 3).toLowerCase()]; return n ? `${y} 年 ${n} 月` : m; })
    .replace(/\s+[–-]\s+/g, ' 至 '); // ranges have spaces round the dash; "2025–26 财年" doesn't
}

// NSW files support-unit, behaviour, mental-health and hospital schools as "Other school"; their subtype
// says what they are. Those count as special schools; a 7–12 "other" school is a secondary school.
export function nswLevel(level, subtype) {
  if (level !== 'other' || !subtype) return level;
  if (/support needs|learning support|hospital|physical difficult|remedial|juvenile justice/i.test(subtype)) return 'special';
  if (/year 7 to year 12/i.test(subtype)) return 'secondary';
  return level;
}

// Census 2021 language codes (ABS CL_C21_LANP02) used in suburb profiles: [English, Chinese].
export const LANG_NAMES = {
  8: ['Australian Indigenous languages', '澳洲原住民语言'], 1403: ['Afrikaans', '南非荷兰语'], 1504: ['Samoan', '萨摩亚语'], 2302: ['Portuguese', '葡萄牙语'],
  2305: ['French', '法语'], 2306: ['German', '德语'], 3103: ['Italian', '意大利语'], 3106: ['Spanish', '西班牙语'], 3204: ['Croatian', '克罗地亚语'],
  3205: ['Greek', '希腊语'], 3206: ['Macedonian', '马其顿语'], 3213: ['Serbian', '塞尔维亚语'], 3307: ['Polish', '波兰语'], 3308: ['Russian', '俄语'],
  4106: ['Persian', '波斯语'], 4202: ['Arabic', '阿拉伯语'], 4301: ['Turkish', '土耳其语'], 5102: ['Malayalam', '马拉雅拉姆语'], 5103: ['Tamil', '泰米尔语'],
  5107: ['Vietnamese', '越南语'], 5201: ['Bengali', '孟加拉语'], 5202: ['Gujarati', '古吉拉特语'], 5203: ['Hindi', '印地语'], 5206: ['Nepali', '尼泊尔语'],
  5207: ['Punjabi', '旁遮普语'], 5211: ['Sinhalese', '僧伽罗语'], 5212: ['Urdu', '乌尔都语'], 6301: ['Khmer', '高棉语'], 6402: ['Thai', '泰语'],
  6504: ['Indonesian', '印尼语'], 6511: ['Tagalog', '他加禄语'], 6512: ['Filipino', '菲律宾语'], 6902: ['Korean', '韩语'], 7101: ['Cantonese', '粤语'],
  7104: ['Mandarin', '普通话'], 7201: ['Japanese', '日语'],
};
