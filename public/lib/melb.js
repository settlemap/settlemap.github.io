// "Today" as Melbourne sees it, for helpers that read a Date's local year, month and day. A reader in China or
// Europe would otherwise get the weekend, holidays and term dates for their own calendar day.
export function melbToday(now = new Date()) {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne' }).format(now).split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}
