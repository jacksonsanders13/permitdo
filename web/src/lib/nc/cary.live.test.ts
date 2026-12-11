import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { CARY } from "../../domain/nc/cary";
import { centroid } from "../../domain/nc/geometry";
import { analyzeLot, dropImplausibleBuildings } from "../../domain/nc/lot";
import { placeShed, planFence } from "../../domain/nc/placement";
import { buildingsNear, caryStreetClasses, findParcels, parseAddress, streetsNear, zoningAt } from "./gis";

// Hits Wake County and FEMA GIS for real Cary houses. Off by default; run with NC_LIVE=1 npx vitest run cary.live
describe.skipIf(!process.env.NC_LIVE)("Cary on real lots (live)", () => {
  it("finds, reads and places a shed and a fence on Cary houses", async () => {
    const q = new URLSearchParams({ f: "json", where: "PLANNING_JURISDICTION='CA' AND HEATEDAREA > 1200 AND HEATEDAREA < 3600 AND CALC_AREA > 0.2 AND CALC_AREA < 1.2", outFields: "SITE_ADDRESS", returnGeometry: "false", resultRecordCount: "120" });
    const all = (await (await fetch(`https://maps.wake.gov/arcgis/rest/services/Property/Parcels/MapServer/0/query?${q}`)).json()) as { features: { attributes: { SITE_ADDRESS: string } }[] };
    const sample = all.features.filter((_, i) => i % 8 === 0);
    let tried = 0;
    let placed = 0;
    for (const s of sample) {
      const addr = parseAddress(s.attributes.SITE_ADDRESS);
      const p = addr && (await findParcels(addr)).find((x) => x.jurisdiction === "CA");
      if (!p) continue;
      const c = centroid(p.ring);
      const [streets, raw, zoning, streetClasses] = await Promise.all([streetsNear(p.ring), buildingsNear(p.ring, "CA"), zoningAt(c, "CA"), caryStreetClasses(p.ring)]);
      const buildings = dropImplausibleBuildings(raw, p.ring, p.heatedArea);
      if (buildings.length < raw.length) console.log(p.address, `| dropped ${raw.length - buildings.length} outline(s) too big for ${p.heatedArea} heated sq ft`);
      const why = CARY.unsupportedZoning(zoning?.code ?? null);
      if (why) {
        console.log(p.address, "|", zoning?.code, "| not covered");
        continue;
      }
      let lot;
      try {
        lot = analyzeLot({ ring: p.ring, streets, buildings, siteStreet: p.siteStreet });
      } catch {
        console.log(p.address, "no front");
        continue;
      }
      tried++;
      const ctx = { zoning: zoning?.code ?? null, heatedArea: p.heatedArea, inTownLimits: p.inTown, streetClasses };
      const shed = placeShed(lot, { width: 10, depth: 12, height: 10 }, { depth: "back", lateral: "left" }, CARY, ctx);
      const fence = planFence(lot, "backyard", { height: 6, style: "privacy" }, CARY, ctx);
      if (shed.rect) placed++;
      console.log(
        p.address, "|", zoning?.code, JSON.stringify(streetClasses), "|", Math.round(lot.areaSqft), "sqft |", lot.house ? `house ${Math.round(lot.house.area)}` : "NO HOUSE", `+${lot.others.length} other`,
        "| shed:", shed.rect ? `rear ${Math.round(shed.gaps!.rear)} left ${Math.round(shed.gaps!.left)}` : shed.findings.filter((f) => f.level === "fail").map((f) => f.message).join("; "),
        "| fence:", fence.length, "ft, street segs", fence.streetSegments.length, fence.findings.filter((f) => f.level === "fail").map((f) => f.message).join("; ") || "ok",
      );
    }
    expect(tried).toBeGreaterThan(3);
    expect(placed).toBeGreaterThan(tried / 2);
    console.log(`placed ${placed}/${tried}`);
  }, 180_000);
});
