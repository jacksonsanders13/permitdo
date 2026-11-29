import { cn } from "@/lib/cn";
import type { Outcome } from "@/domain/rules/types";

const verdict: Record<Outcome, { label: string; cls: string; dot: string }> = {
  pass: { label: "Pass", cls: "bg-pass-bg text-pass", dot: "bg-pass" },
  fail: { label: "Fail", cls: "bg-fail-bg text-fail", dot: "bg-fail" },
  engineer: { label: "Engineer", cls: "bg-eng-bg text-eng", dot: "bg-eng" },
  warn: { label: "Check", cls: "bg-eng-bg text-eng", dot: "bg-eng" },
};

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
  needs_confirmation: { label: "Needs checks", cls: "bg-ground text-ink-2 ring-line" },
  checked: { label: "Checked", cls: "bg-surface text-ink ring-line-strong" },
  approved: { label: "Approved", cls: "bg-pass-bg text-pass ring-pass/20" },
  filed: { label: "Filed", cls: "bg-ink text-white ring-ink" },
  corrections: { label: "Corrections", cls: "bg-eng-bg text-eng ring-eng/20" },
  issued: { label: "Issued", cls: "bg-pass-bg text-pass ring-pass/20" },
  closed: { label: "Closed", cls: "bg-ground text-ink-3 ring-line" },
  cancelled: { label: "Cancelled", cls: "bg-ground text-ink-3 ring-line" },
};

export function StatusBadge({ value }: { value: string }) {
  const s = status[value] ?? { label: value, cls: "bg-ground text-ink-2 ring-line" };
  return <span className={cn("inline-flex rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset", s.cls)}>{s.label}</span>;
}
