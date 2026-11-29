import { cn } from "@/lib/cn";
import { PLANS, type Plan } from "@/domain/plans";

function Check() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0 text-brand" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

/**
 * The three plans side by side, Pro in the middle and set apart (owner's pricing, 2026-11-29).
 * `action` renders each plan's button: checkout on Billing, sign-up on the public Pricing page.
 */
export function PlanCards({ action, current }: { action: (p: Plan) => React.ReactNode; current?: Plan["id"] | null }) {
  return (
    <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-3">
      {PLANS.map((p) => (
        <div
          key={p.id}
          className={cn(
            "relative flex flex-col gap-5 rounded-2xl border bg-surface p-6",
            p.highlight ? "border-brand shadow-[0_16px_40px_-20px_rgb(80_72_229_/_0.45)] md:-my-3 md:py-9" : "border-line",
          )}
        >
          {p.highlight ? <span className="absolute -top-3 left-6 rounded-full bg-brand px-3 py-1 text-xs font-semibold text-white">Most popular</span> : null}
          <div>
            <h3 className="text-lg font-semibold">{p.name}</h3>
            <p className="text-sm text-ink-2">{p.blurb}</p>
          </div>
          <div className="flex items-baseline gap-1">
            <span className="display num text-[40px] leading-none">${p.priceMonthly}</span>
            <span className="text-sm text-ink-2">/ month</span>
          </div>
          <ul className="flex flex-1 flex-col gap-2.5">
            {p.features.map((f) => (
              <li key={f} className="flex gap-2.5 text-sm">
                <Check />
                {f}
              </li>
            ))}
          </ul>
          <div>{current === p.id ? <span className="inline-flex h-10 items-center text-sm font-semibold text-ink-2">Your current plan</span> : action(p)}</div>
        </div>
      ))}
    </div>
  );
}
