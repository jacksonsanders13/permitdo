import { describe, expect, it } from "vitest";
import { detectSwitch, detectType, isYes, nextQuestion, prefillFrom, readHeight, readSize, readStyle } from "./conversation";

describe("changing the job mid-chat", () => {
  it("switches when they say so", () => {
    for (const t of ["actually it's a shed", "Actually I want a shed instead", "make it a shed", "shed", "A shed.", "a 10x12 shed", "shed permit", "no, I need a shed", "switch to a shed", "I meant a shed not a fence", "scratch that, shed"]) {
      expect(detectSwitch(t, "fence"), t).toBe("shed");
    }
    for (const t of ["actually it's a fence", "I want a fence instead", "fence", "a fence permit", "never mind, I'm doing a fence"]) {
      expect(detectSwitch(t, "shed"), t).toBe("fence");
    }
  });
  it("doesn't switch on a landmark or an answer", () => {
    for (const t of ["along the back, behind the shed", "next to the old shed", "6 feet", "privacy", "around the backyard up to the shed", "the whole back line", "fence goes from the house to the shed"]) {
      expect(detectSwitch(t, "fence"), t).toBeNull();
    }
    for (const t of ["back corner by the fence", "behind the house near the fence", "10 by 12", "8 feet tall", "against the fence in the back left"]) {
      expect(detectSwitch(t, "shed"), t).toBeNull();
    }
  });
});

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
