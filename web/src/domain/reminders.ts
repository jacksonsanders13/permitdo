/**
 * When to remind about a deadline. Pure, so it's tested without a clock or a database.
 * Reminders go 7 days, 2 days and on the day before the due date, then once the day after if
 * it's still open. Each step has its own key, so a reminder job that runs twice sends nothing twice.
 */
export const REMINDER_STEPS = [7, 2, 0, -1] as const;

export const daysBetween = (fromIso: string, toIso: string) =>
  Math.round((Date.parse(`${toIso}T12:00:00Z`) - Date.parse(`${fromIso}T12:00:00Z`)) / 86_400_000);

/**
 * The step that applies today, or null. A step applies from its day until the next step's day,
 * so a missed run (server down for a day) still catches up instead of skipping the reminder.
 */
export function reminderStep(todayIso: string, dueIso: string): (typeof REMINDER_STEPS)[number] | null {
  const left = daysBetween(todayIso, dueIso);
  if (left > 7) return null;
  if (left >= 3) return 7; // the week-out reminder (also covers a deadline first entered 3–7 days out)
  if (left >= 1) return 2;
  if (left === 0) return 0;
  if (left >= -3) return -1; // one "overdue" note, not daily nagging
  return null;
}

/** After this date an unmet deadline is recorded as missed. */
export const isMissed = (todayIso: string, dueIso: string) => daysBetween(todayIso, dueIso) < 0;
