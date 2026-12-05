import { cn } from "@/lib/cn";
type Outcome = "pass" | "fail" | "engineer" | "warn";

/*
 * Results and statuses are words, not pills: a coloured dot and a coloured label sitting in the
 * text, with no fill, ring or rounded box around them.
 */
const verdict: Record<Outcome, { label: string; text: string; dot: string }> = {
  pass: { label: "Pass", text: "text-pass-ink", dot: "bg-pass" },
  fail: { label: "Fail", text: "text-fail-ink", dot: "bg-fail" },
  engineer: { label: "Engineer", text: "text-eng-ink", dot: "bg-eng" },
  // "Review", not "Check": "Check" read like the "Run checks" command.
  warn: { label: "Review", text: "text-eng-ink", dot: "bg-eng" },
};

function Mark({ label, text, dot, className }: { label: string; text: string; dot: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[13px] font-semibold whitespace-nowrap", text, className)}>
      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", dot)} />
      {label}
    </span>
  );
}

/** Not a check result: something PermitDo itself is doing (e.g. verifying the license). */
export function PendingBadge({ label = "Pending" }: { label?: string }) {
  return <Mark label={label} text="text-brand-deep" dot="bg-brand" />;
}

export function VerdictBadge({ outcome, className }: { outcome: Outcome; className?: string }) {
  const v = verdict[outcome];
  return <Mark label={v.label} text={v.text} dot={v.dot} className={className} />;
}

const status: Record<string, { label: string; text: string; dot: string }> = {
  draft: { label: "Draft", text: "text-ink-2", dot: "bg-line-strong" },
  reading: { label: "Reading documents", text: "text-ink-2", dot: "bg-line-strong" },
  // Status is where the job is, not whether it passed (the verdict says that). "Checked" read like "approved".
  needs_confirmation: { label: "Not checked", text: "text-ink-2", dot: "bg-line-strong" },
  checked: { label: "Checks run", text: "text-ink", dot: "bg-ink-2" },
  approved: { label: "Approved", text: "text-pass-ink", dot: "bg-pass" },
  filed: { label: "Filed", text: "text-ink", dot: "bg-ink" },
  corrections: { label: "Corrections", text: "text-eng-ink", dot: "bg-eng" },
  issued: { label: "Issued", text: "text-pass-ink", dot: "bg-pass" },
  closed: { label: "Closed", text: "text-ink-3", dot: "bg-line-strong" },
  cancelled: { label: "Cancelled", text: "text-ink-3", dot: "bg-line-strong" },
};

export function StatusBadge({ value }: { value: string }) {
  const s = status[value] ?? { label: value, text: "text-ink-2", dot: "bg-line-strong" };
  return <Mark label={s.label} text={s.text} dot={s.dot} />;
}
