import { planModel } from "@/domain/nc/drawing";
import { analyzeLot } from "@/domain/nc/lot";
import { placeShed, readPlacement } from "@/domain/nc/placement";
import { SitePlan } from "./site-plan";
import { RALEIGH } from "@/domain/nc/raleigh";

/**
 * A sample lot run through the real placement code: 80 x 150 ft, a house 25 ft back, and a 10 x 12
 * shed "in the back left corner". Used where the product shows itself (landing, sign-in).
 */
export function samplePlan() {
  const lot = analyzeLot({
    ring: [
      { x: 0, y: 0 },
      { x: 80, y: 0 },
      { x: 80, y: 150 },
      { x: 0, y: 150 },
    ],
    streets: [{ name: "SAMPLE ST", path: [{ x: -100, y: -25 }, { x: 200, y: -25 }] }],
    buildings: [
      [
        { x: 18, y: 25 },
        { x: 62, y: 25 },
        { x: 62, y: 72 },
        { x: 18, y: 72 },
      ],
    ],
    siteStreet: "SAMPLE",
  });
  const spec = { width: 10, depth: 12, height: 10 };
  const p = placeShed(lot, spec, readPlacement("back left corner"), RALEIGH, { zoning: null, heatedArea: 2000 });
  return { model: planModel(lot, { shed: { rect: p.rect!, ...spec } }), findings: p.findings };
}

export function SamplePlan({ className }: { className?: string }) {
  return <SitePlan model={samplePlan().model} className={className} />;
}
