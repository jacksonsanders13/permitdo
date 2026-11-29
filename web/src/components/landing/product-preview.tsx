import { Elevation } from "@/components/elevation";
import { MarkTag } from "@/components/mark-tag";
import { VerdictBadge } from "@/components/ui/badge";

/**
 * The product's answer for the hero's house: the same openings in the same order, then the one
 * thing to fix at reading size, laid out the way the job page shows it. Labelled as a sample.
 * No fake browser chrome. On phones only the fix shows; the hero already drew the house.
 */
const openings = [
  { mark: "W1", type: "Single hung", widthIn: 37, heightIn: 63, units: 1, outcome: "pass" as const },
  { mark: "W2", type: "Single hung", widthIn: 37.5, heightIn: 63, units: 1, outcome: "fail" as const },
  { mark: "D1", type: "French door", widthIn: 72, heightIn: 80, units: 1, outcome: "pass" as const },
  { mark: "W3", type: "Horizontal roller", widthIn: 72, heightIn: 50, units: 1, outcome: "pass" as const },
];

export function ProductPreview() {
  return (
    <figure className="overflow-hidden rounded-2xl border border-line bg-surface text-ink shadow-[0_24px_64px_-24px_rgb(19_32_51_/_0.35)]">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3 sm:px-8">
        <span className="truncate text-sm font-medium">1420 SW 12th Ave, City of Miami</span>
        <span className="shrink-0 text-sm text-ink-2">Sample job</span>
      </div>
      <div className="px-5 pt-6 pb-6 sm:px-8">
        <div className="mx-auto hidden max-w-[560px] md:block">
          <Elevation openings={openings} />
        </div>
        <div className="md:mt-6 md:border-t md:border-line md:pt-5">
          <p className="text-lg font-semibold">Not ready: 1 thing to fix</p>
          <ol aria-label="To fix" className="mt-3 border-y border-line">
            <li className="flex items-start gap-3 py-4">
              <span className="num mt-0.5 text-sm text-ink-3">1</span>
              <MarkTag mark="W2" />
              <p className="min-w-0 text-[15px] leading-snug">
                <span className="text-ink">Negative pressure: rated −70 psf is below required −72 psf</span>
                <span className="mt-1 block text-sm text-ink-2">Pick a rating row rated at least −72 psf, or add one from the NOA&apos;s table</span>
              </p>
              <span className="ml-auto hidden shrink-0 sm:block"><VerdictBadge outcome="fail" /></span>
            </li>
          </ol>
        </div>
      </div>
      <figcaption className="sr-only">Sample job: four openings checked against their NOAs, W2 fails on negative pressure</figcaption>
    </figure>
  );
}
