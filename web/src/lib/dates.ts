const floridaDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });

/** Today's date in Florida, `YYYY-MM-DD`. The rules engine compares calendar dates in local time. */
export function todayInFlorida(): string {
  return floridaDate.format(new Date());
}

/** A timestamp's calendar date in Florida, `YYYY-MM-DD`. */
export function floridaDateOf(timestamp: string): string {
  return floridaDate.format(new Date(timestamp));
}
