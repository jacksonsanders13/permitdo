import { cn } from "@/lib/cn";
import { PERMIT_PRICE, PLANS, type Plan } from "@/domain/plans";

function Check() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0 text-brand" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

/**
 * Pay as you go next to Contractor Pro (owner's pricing, 2026-12-03). Pro is the one outlined card,
 * and the line under its price does the maths: it's cheaper from the third permit of the month.
 * `action` renders each plan's button: checkout on Billing, sign-up on the public Pricing page.
 */
export function PlanCards({ action, current }: { action: (p: Plan) => React.ReactNode; current?: Plan["id"] | null }) {
  return (
    <div className="mx-auto grid max-w-[820px] grid-cols-1 items-stretch gap-4 md:grid-cols-2">
      {PLANS.map((p) => (
        <div
          key={p.id}
          className={cn(
            "flex flex-col gap-5 rounded-2xl bg-surface p-6",
            p.highlight && "shadow-[0_16px_40px_-20px_rgb(80_72_229_/_0.45)] ring-2 ring-brand md:-my-3 md:py-9",
          )}
        >
          <div>
            <h3 className="text-lg font-semibold">
              {p.name}
              {p.highlight ? <span className="ml-2 text-sm font-medium text-brand-deep">Most popular</span> : null}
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
