import { describe, expect, it } from "vitest";
import { safeNext } from "./next-path";

describe("safeNext", () => {
  it("keeps same-site paths with their query", () => {
    expect(safeNext("/invite/abc123")).toBe("/invite/abc123");
    expect(safeNext("/permits/1?tab=x")).toBe("/permits/1?tab=x");
  });
  it("refuses anything that leaves the site", () => {
    for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "evil.com", "javascript:alert(1)", "", null, undefined]) {
      expect(safeNext(bad)).toBe("/permits");
    }
  });
  it("keeps an encoded line break encoded (it stays a same-site path, never a header)", () => {
    expect(safeNext("/x%0d%0aSet-Cookie:a")).toBe("/x%0d%0aSet-Cookie:a");
  });
  it("uses the fallback given", () => {
    expect(safeNext("//x", "/")).toBe("/");
  });
});
