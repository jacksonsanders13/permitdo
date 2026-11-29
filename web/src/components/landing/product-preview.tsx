import { Elevation } from "@/components/elevation";
import { MarkTag } from "@/components/mark-tag";
import { VerdictBadge } from "@/components/ui/badge";

/**
 * The product, rising out of the hero: one real job page moment, built with the app's own
 * components. Sample data (labelled) matching what the checks actually produce.
 */
const openings = [
  { mark: "W1", type: "Single hung", widthIn: 37, heightIn: 63, units: 1, outcome: "pass" as const },
  { mark: "W2", type: "Single hung", widthIn: 37.5, heightIn: 63, units: 1, outcome: "fail" as const },
  { mark: "W3", type: "Horizontal roller", widthIn: 72, heightIn: 50, units: 1, outcome: "pass" as const },
  { mark: "D1", type: "French door", widthIn: 72, heightIn: 80, units: 1, outcome: "pass" as const },
];

export function ProductPreview() {
  return (
    <figure className="overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_24px_64px_-24px_rgb(19_32_51_/_0.35)]">
      {/* window chrome */}
      <div className="flex items-center gap-2 border-b border-line bg-ground px-4 py-3">
        <span className="size-2.5 rounded-full bg-line-strong" />
        <span className="size-2.5 rounded-full bg-line-strong" />
        <span className="size-2.5 rounded-full bg-line-strong" />
        <span className="ml-3 truncate text-xs text-ink-2">1420 SW 12th Ave, City of Miami</span>
      </div>
      <div className="px-5 pt-6 pb-5 sm:px-8">
        <Elevation openings={openings} />
        <div className="mt-5 border-t border-line pt-4">
          <p className="text-lg font-semibold">Not ready: 1 thing to fix</p>
          <p className="text-sm text-ink-2">To fix: 1 opening fails</p>
        </div>
        <div className="mt-4 flex flex-col gap-3 rounded-xl bg-ground p-4 sm:flex-row sm:items-start">
          <div className="flex shrink-0 items-center gap-3">
            <MarkTag mark="W2" />
            <VerdictBadge outcome="fail" />
          </div>
          <p className="text-sm leading-snug">
            <span className="text-fail-ink">Negative pressure: rated −70 psf is below required −72 psf</span>
            <span className="block text-ink-2">Pick a rating row rated at least −72 psf, or add one from the NOA&apos;s table</span>
          </p>
        </div>
      </div>
      <figcaption className="sr-only">Example: a job with four openings checked against their NOAs, one failing on negative pressure</figcaption>
    </figure>
  );
}
