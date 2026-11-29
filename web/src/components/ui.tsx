import type { ReactNode } from "react";

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium text-ink">{label}</span>
      {children}
      {hint ? <span className="text-xs text-mute">{hint}</span> : null}
    </label>
  );
}

export const inputCls =
  "h-10 rounded-md border border-line bg-paper px-3 text-base text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/25";

export function Button({ children, kind = "primary", ...rest }: { children: ReactNode; kind?: "primary" | "ghost" | "danger" } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const cls = {
    primary: "bg-brand text-white hover:bg-brand-deep",
    ghost: "border border-line text-ink hover:bg-soft",
    danger: "text-fail hover:bg-fail/10",
  }[kind];
  return (
    <button {...rest} className={`inline-flex h-10 items-center justify-center rounded-md px-4 text-sm font-semibold transition-colors disabled:opacity-50 ${cls} ${rest.className ?? ""}`}>
      {children}
    </button>
  );
}

const outcomeStyle = {
  pass: "bg-pass text-white",
  warn: "bg-warn text-ink",
  engineer: "bg-warn text-ink",
  fail: "bg-fail text-white",
} as const;
const outcomeLabel = { pass: "Pass", warn: "Check", engineer: "Engineer", fail: "Fail" } as const;

export function OutcomeChip({ outcome }: { outcome: keyof typeof outcomeStyle }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${outcomeStyle[outcome]}`}>{outcomeLabel[outcome]}</span>;
}

export function Banner({ tone, children }: { tone: "error" | "info"; children: ReactNode }) {
  const cls = tone === "error" ? "border-fail/40 bg-fail/10 text-ink" : "border-brand/30 bg-brand/10 text-ink";
  return <div className={`rounded-md border px-4 py-3 text-sm ${cls}`} role={tone === "error" ? "alert" : "status"}>{children}</div>;
}

export function Card({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-paper">
      <header className="flex items-center justify-between gap-4 border-b border-line px-5 py-3">
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        {action}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}
