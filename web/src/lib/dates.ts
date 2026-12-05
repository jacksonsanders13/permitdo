const easternDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });

/** Today's date in Eastern time (North Carolina), `YYYY-MM-DD`. Dates are compared as local calendar days. */
export function todayLocal(): string {
  return easternDate.format(new Date());
}

/** A timestamp's calendar date in Eastern time, `YYYY-MM-DD`. */
export function localDateOf(timestamp: string): string {
  return easternDate.format(new Date(timestamp));
}
