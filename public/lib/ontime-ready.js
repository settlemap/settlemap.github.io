// A line's on-time share is shown once it has 7 days and 100 trips counted; fewer swing too much on one bad day.
// The /ontime/ page, My place and suburb pages all use this one rule.
export const MIN_DAYS = 7, MIN_TRIPS = 100;
export const ready = (q) => !!q && q.days >= MIN_DAYS && q.n >= MIN_TRIPS;
