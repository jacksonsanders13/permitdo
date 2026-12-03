import { cn } from "@/lib/cn";

/** The one panel recipe: white surface on the grey ground, 16px radius, no border. Height follows content (grids use items-start). */
export function Panel({ children, className, id, label }: { children: React.ReactNode; className?: string; id?: string; label?: string }) {
  return (
    <section id={id} aria-label={label} className={cn("min-w-0 rounded-2xl bg-surface", className)}>
      {children}
    </section>
  );
}

/** The one panel header: 56px tall, 20px sides, title left, optional action right. */
export function PanelHeader({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <header className="flex h-14 items-center justify-between gap-4 px-5">
      <h2 className="display text-[22px]">{title}</h2>
      {action}
    </header>
  );
}

/** Empty state inside a panel: left-aligned, one padding everywhere. */
export function PanelEmpty({ children }: { children: React.ReactNode }) {
  return <p className="px-5 pt-1 pb-8 text-sm text-ink-2">{children}</p>;
}

/** The one notice: info (brand tint) or error (fail tint). */
export function Notice({ tone = "info", children, className }: { tone?: "info" | "error"; children: React.ReactNode; className?: string }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("rounded-xl px-4 py-3 text-sm", tone === "error" ? "bg-fail-bg text-fail-ink" : "bg-brand-tint text-ink", className)}
    >
      {children}
    </div>
  );
}
