import { cn } from "@/lib/cn";
import { PERMIT_PRICE, PLANS, type Plan } from "@/domain/plans";

function Check() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0 text-ink-3" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

/**
 * Pay as you go next to Contractor Pro (owner's pricing, 2026-12-03). Two plain cards of equal
 * weight; the line under Pro's price does the maths, and the buttons say which one leads.
 * `action` renders each plan's button: checkout on Billing, sign-up on the public Pricing page.
 */
export function PlanCards({ action, current, className }: { action: (p: Plan) => React.ReactNode; current?: Plan["id"] | null; className?: string }) {
  return (
    <div className={cn("grid max-w-[820px] grid-cols-1 items-stretch gap-4 md:grid-cols-2", className)}>
      {PLANS.map((p) => (
        <div key={p.id} className="flex flex-col gap-5 rounded-2xl bg-surface p-6">
          <div>
            <h3 className="text-lg font-semibold">
              {p.name}
            </h3>
            <p className="text-sm text-ink-2">{p.blurb}</p>
          </div>
          <div>
            <div className="flex items-baseline gap-1">
              <span className="display num text-[40px] leading-none">${p.priceMonthly ?? PERMIT_PRICE}</span>
              <span className="text-sm text-ink-2">{p.priceMonthly ? "/ month" : "/ permit"}</span>
            </div>
            <p className="mt-2 text-sm text-ink-2">
              {p.priceMonthly ? `About $${(p.priceMonthly / p.permitsIncluded).toFixed(2)} a permit if you file ${p.permitsIncluded}` : "Nothing to pay until you download a permit"}
            </p>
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
