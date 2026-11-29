import { cn } from "@/lib/cn";
import type { Outcome } from "@/domain/rules/types";

const verdict: Record<Outcome, { label: string; cls: string; dot: string }> = {
  pass: { label: "Pass", cls: "bg-pass-bg text-pass-ink", dot: "bg-pass" },
  fail: { label: "Fail", cls: "bg-fail-bg text-fail-ink", dot: "bg-fail" },
  engineer: { label: "Engineer", cls: "bg-eng-bg text-eng-ink", dot: "bg-eng" },
  // "Review", not "Check": "Check" read like the "Run checks" command (UTA FRC-008).
  warn: { label: "Review", cls: "bg-eng-bg text-eng-ink", dot: "bg-eng" },
};

/** Not a check result: something PermitDo itself is doing (e.g. verifying the license). */
export function PendingBadge({ label = "Pending" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-tint px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-brand-deep">
      <span className="size-1.5 rounded-full bg-brand" />
      {label}
    </span>
  );
}

export function VerdictBadge({ outcome, className }: { outcome: Outcome; className?: string }) {
  const v = verdict[outcome];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap", v.cls, className)}>
      <span className={cn("size-1.5 rounded-full", v.dot)} />
      {v.label}
    </span>
  );
}

const status: Record<string, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-ground text-ink-2 ring-line" },
  reading: { label: "Reading documents", cls: "bg-ground text-ink-2 ring-line" },
  // Status is where the job is, not whether it passed (the verdict says that). "Checked" read like "approved".
  needs_confirmation: { label: "Not checked", cls: "bg-ground text-ink-2 ring-line" },
  checked: { label: "Checks run", cls: "bg-surface text-ink ring-line-strong" },
  approved: { label: "Approved", cls: "bg-pass-bg text-pass-ink ring-pass/20" },
  filed: { label: "Filed", cls: "bg-ink text-white ring-ink" },
  corrections: { label: "Corrections", cls: "bg-eng-bg text-eng-ink ring-eng/20" },
  issued: { label: "Issued", cls: "bg-pass-bg text-pass-ink ring-pass/20" },
  closed: { label: "Closed", cls: "bg-ground text-ink-3 ring-line" },
  cancelled: { label: "Cancelled", cls: "bg-ground text-ink-3 ring-line" },
};

export function StatusBadge({ value }: { value: string }) {
  const s = status[value] ?? { label: value, cls: "bg-ground text-ink-2 ring-line" };
  return <span className={cn("inline-flex rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset", s.cls)}>{s.label}</span>;
}
