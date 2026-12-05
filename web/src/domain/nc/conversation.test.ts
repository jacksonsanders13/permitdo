import { describe, expect, it } from "vitest";
import { detectType, isYes, nextQuestion, prefillFrom, readHeight, readSize, readStyle } from "./conversation";

describe("reading the job", () => {
  it("tells fence from shed", () => {
    expect(detectType("hey I got a house on 123 fake street and I need a permit to build them a fence")).toBe("fence");
    expect(detectType("need a permit for a 10x12 storage shed")).toBe("shed");
    expect(detectType("need a permit at 5 oak st")).toBeNull();
  });
  it("reads sizes, heights and styles the way people say them", () => {
    expect(readSize("10 by 12")).toEqual({ width: 10, depth: 12 });
    expect(readSize("ten by twelve feet")).toEqual({ width: 10, depth: 12 });
    expect(readSize("12x16")).toEqual({ width: 12, depth: 16 });
    expect(readHeight("six foot")).toBe(6);
    expect(readHeight("6'")).toBe(6);
    expect(readHeight("48 inches")).toBe(4);
    expect(readStyle("wood privacy")).toBe("privacy");
    expect(readStyle("chain-link")).toBe("chain_link");
    expect(readStyle("aluminum picket")).toBe("picket");
  });
  it("doesn't ask again what the first message said", () => {
    const a = prefillFrom("I need a permit for a 6 foot wood privacy fence around the backyard at 12 Oak St", "fence");
    expect(a).toMatchObject({ height: 6, style: "privacy" });
    expect(a.location).toContain("around the backyard");
    expect(nextQuestion("fence", a, false)?.id).toBe("value");
    const s = prefillFrom("10x12 shed, 10 ft tall", "shed");
    expect(s).toMatchObject({ width: 10, depth: 12, height: 10 });
    expect(nextQuestion("shed", s, false)?.id).toBe("location");
  });
  it("knows a yes", () => {
    expect(isYes("looks good")).toBe(true);
    expect(isYes("yeah send it")).toBe(true);
    expect(isYes("move it left")).toBe(false);
  });
});
