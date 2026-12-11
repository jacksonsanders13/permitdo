import { describe, expect, it, vi } from "vitest";
import { centroid } from "../../domain/nc/geometry";
import { analyzeLot } from "../../domain/nc/lot";
import { placeShed, planFence } from "../../domain/nc/placement";
import { RALEIGH } from "../../domain/nc/raleigh";

vi.mock("server-only", () => ({}));

// Hits Wake County and City of Raleigh GIS. Off by default; run with NC_LIVE=1 npx vitest run gis.live
describe.skipIf(!process.env.NC_LIVE)("Wake/Raleigh GIS (live)", () => {
  it("reads 1518 Fayetteville St end to end", async () => {
    const g = await import("./gis");
    const addr = g.parseAddress("hey I got a house on 1518 fayetteville street and need a fence permit");
    expect(addr).toEqual({ number: "1518", street: "FAYETTEVILLE ST", name: "FAYETTEVILLE" });
    const [p] = await g.findParcels(addr!);
    expect(p.jurisdiction).toBe("RA");
    const c = centroid(p.ring);
    const [streets, buildings, zoning, overlays] = await Promise.all([g.streetsNear(p.ring), g.buildingsNear(p.ring), g.zoningAt(c), g.overlaysAt(c)]);
    expect(streets.length).toBeGreaterThan(0);
    expect(zoning?.code).toMatch(/^R-/);
    const lot = analyzeLot({ ring: p.ring, streets, buildings, siteStreet: p.siteStreet });
    console.log(JSON.stringify({ address: p.address, acres: p.acres, sqft: Math.round(lot.areaSqft), zoning, overlays: overlays.map((o) => o.name), sides: lot.sides.map((s) => `${s.kind}:${Math.round(s.length)}${s.street ? `(${s.street})` : ""}`), house: !!lot.house, corner: lot.corner }));
    const shed = placeShed(lot, { width: 10, depth: 12, height: 10 }, { depth: "back", lateral: "left" }, RALEIGH, { zoning: null, heatedArea: p.heatedArea });
    console.log(JSON.stringify({ shed: shed.rect, gaps: shed.gaps, fails: shed.findings.filter((f) => f.level === "fail").map((f) => f.message) }));
    const fence = planFence(lot, "backyard", { height: 6, style: "privacy" }, RALEIGH, { zoning: null, heatedArea: null });
    console.log(JSON.stringify({ fenceLength: fence.length, fails: fence.findings.filter((f) => f.level === "fail").map((f) => f.message) }));
  }, 60_000);
});
