// The feedback Worker's summary in the shape the suburb page's residents card reads: per question, how many
// said yes out of those who said yes or no ("not sure" is left out of the share).
export function lifeItems(topic, min = 10) {
  if (!topic) return { n: 0, min, items: [] };
  const items = Object.entries(topic.q || {}).map(([key, c]) => ({ key, yes: c.yes || 0, n: (c.yes || 0) + (c.no || 0) }));
  return { n: topic.n, min, items };
}
/** Aircraft noise: the share who hear more than the planning map suggests, once there are enough reports. */
export function noiseLine(topic) {
  if (!topic || topic.hidden || !topic.q?.level) return null;
  const l = topic.q.level, n = (l.more || 0) + (l.same || 0) + (l.less || 0);
  return n ? { n, more: l.more || 0, night: topic.q.night?.yes || 0 } : null;
}
