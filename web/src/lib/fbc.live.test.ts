import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

// Hits the real floridabuilding.org. Off by default; run with FBC_LIVE=1 npx vitest run fbc.live
describe.skipIf(!process.env.FBC_LIVE)("floridabuilding.org (live)", () => {
  it("finds FL27077 and reads its status", async () => {
    const { fetchFbcStatus } = await import("./fbc");
    const r = await fetchFbcStatus("FL27077", "", 2023);
    expect(r.application).toMatch(/^FL27077/);
    expect(r.status).toBe("approved");
  }, 40_000);
  it("an unknown number is not found", async () => {
    const { fetchFbcStatus } = await import("./fbc");
    expect((await fetchFbcStatus("999999", "", 2023)).status).toBe("not_found");
  }, 60_000);
});
