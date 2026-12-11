import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { centroid } from "../../domain/nc/geometry";
import { GARNER } from "../../domain/nc/garner";
import { analyzeLot } from "../../domain/nc/lot";
import { placeShed, planFence } from "../../domain/nc/placement";
import { buildingsNear, findParcels, parseAddress, streetsNear, zoningAt } from "./gis";

// Hits Wake County and FEMA GIS for real Garner houses. Off by default; run with NC_LIVE=1 npx vitest run garner.live
describe.skipIf(!process.env.NC_LIVE)("Garner on real lots (live)", () => {
  it("finds, reads and places a shed and a fence on Garner houses", async () => {
    const q = new URLSearchParams({ f: "json", where: "PLANNING_JURISDICTION='GA' AND HEATEDAREA > 1200 AND HEATEDAREA < 3200 AND CALC_AREA > 0.15 AND CALC_AREA < 0.6", outFields: "SITE_ADDRESS", returnGeometry: "false", resultRecordCount: "8" });
    const sample = (await (await fetch(`https://maps.wake.gov/arcgis/rest/services/Property/Parcels/MapServer/0/query?${q}`)).json()) as { features: { attributes: { SITE_ADDRESS: string } }[] };
    let placed = 0;
    let withHouse = 0;
    for (const s of sample.features) {
      const addr = parseAddress(s.attributes.SITE_ADDRESS)!;
      const p = (await findParcels(addr)).find((x) => x.jurisdiction === "GA");
      if (!p) {
        console.log(s.attributes.SITE_ADDRESS, "not matched back by address");
        continue;
      }
      const c = centroid(p.ring);
      const [streets, buildings, zoning] = await Promise.all([streetsNear(p.ring), buildingsNear(p.ring, "GA"), zoningAt(c, "GA")]);
      let lot;
      try {
        lot = analyzeLot({ ring: p.ring, streets, buildings, siteStreet: p.siteStreet });
      } catch {
        console.log(p.address, "no front");
        continue;
      }
      const ctx = { zoning: zoning?.code ?? null, heatedArea: p.heatedArea };
      const shed = placeShed(lot, { width: 10, depth: 12, height: 10 }, { depth: "back", lateral: "left" }, GARNER, ctx);
      const fence = planFence(lot, "backyard", { height: 6, style: "privacy" }, GARNER, ctx);
      if (fence.streetSegments.length) {
        console.log("  sides:", lot.sides.map((x) => `${x.kind}${x.hand ? `/${x.hand}` : ""} (${Math.round(x.a.x)},${Math.round(x.a.y)})-(${Math.round(x.b.x)},${Math.round(x.b.y)})`).join("; "));
        console.log("  house:", lot.house ? `u ${Math.round(lot.house.u0)}..${Math.round(lot.house.u1)} v ${Math.round(lot.house.v0)}..${Math.round(lot.house.v1)}` : "none");
        console.log("  flagged:", fence.streetSegments.map((i) => { const g = fence.segments[i]; return `(${Math.round(g.a.x)},${Math.round(g.a.y)})-(${Math.round(g.b.x)},${Math.round(g.b.y)})`; }).join("; "));
      }
      if (shed.rect) placed++;
      if (lot.house) withHouse++;
      console.log(
        p.address, "|", zoning?.code, "|", Math.round(lot.areaSqft), "sqft |", lot.house ? `house ${Math.round(lot.house.area)} sqft` : "NO HOUSE", `+${lot.others.length} other`,
        "| shed:", shed.rect ? `rear ${Math.round(shed.gaps!.rear)} left ${Math.round(shed.gaps!.left)}` : shed.findings.filter((f) => f.level === "fail").map((f) => f.message).join("; "),
        "| fence:", fence.length, "ft", fence.findings.filter((f) => f.level === "fail").map((f) => f.message).join("; ") || "ok",
      );
    }
    expect(sample.features.length).toBeGreaterThan(3);
    expect(placed).toBeGreaterThan(sample.features.length / 2);
    console.log(`placed ${placed}/${sample.features.length}, house found on ${withHouse}`);
  }, 120_000);
});
