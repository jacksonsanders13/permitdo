/** "(305) 555-0123", "305.555.0123", "+1 305 555 0123" → "+13055550123"; null if it isn't a valid US number. */
export function toE164(input: string): string | null {
  const d = input.replace(/\D/g, "");
  const ten = d.length === 11 && d.startsWith("1") ? d.slice(1) : d;
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(ten) ? `+1${ten}` : null;
}

/** A deadline reminder text. Plain ASCII (GSM-7), so segments are 160 characters, not 70. */
export function deadlineReminderSms(p: { address: string; daysLeft: number; dueOn: string; url: string }): string {
  const when = p.daysLeft > 1 ? `due in ${p.daysLeft} days` : p.daysLeft === 1 ? "due tomorrow" : p.daysLeft === 0 ? "due today" : `${-p.daysLeft} day${p.daysLeft === -1 ? "" : "s"} overdue`;
  const address = p.address.replace(/[^\x20-\x7e]/g, "").slice(0, 40);
  return `PermitDo: corrections reply for ${address} is ${when} (${p.dueOn}). ${p.url} Reply STOP to opt out.`;
}

/** "+13055550123" → "(305) 555-0123" */
export function formatPhone(e164: string): string {
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : e164;
}
