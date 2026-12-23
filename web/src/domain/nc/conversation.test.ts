import { describe, expect, it } from "vitest";
import { describeNew, detectSwitch, detectType, isYes, mergeAnswers, nextQuestion, prefillFrom, readHeight, readMoney, readSize, readStyle, stripPrice } from "./conversation";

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
  it("reads a size said as long and wide, and a height at the peak (spoken, words run together)", () => {
    const said = "OK, I need a shed permit.At 4605 Westminster Dr. Raleigh, NC The shed is 8 feet long.5 feet wide and seven feet at its peak.";
    const a = prefillFrom(said, "shed");
    expect(a).toMatchObject({ width: 5, depth: 8, height: 7 });
    expect(a.valueCents).toBeUndefined(); // the house number isn't a price
    expect(nextQuestion("shed", a, false)?.id).toBe("location");
    expect(readSize("12 ft wide and 16 ft deep")).toEqual({ width: 12, depth: 16 });
    expect(readSize("the shed is long")).toBeNull();
  });
  it("reads the job's value when it's said", () => {
    expect(prefillFrom("10x12 shed in the back, about $3,500", "shed").valueCents).toBe(350000);
    expect(prefillFrom("6 ft privacy fence, 4k job", "fence").valueCents).toBe(400000);
  });
  it("doesn't take the address as part of the spot", () => {
    expect(prefillFrom("I need a 10 by 12 shed, 10 feet tall, in the back left corner at 1017 Flanders St", "shed").location).toBe("in the back left corner");
    expect(prefillFrom("6 ft privacy fence around the backyard at 12 Oak St.", "fence").location).toBe("around the backyard");
  });
  it("pulls a price out of a location answer", () => {
    const said = "About 10 yards away from their back porch, job is around 2500";
    expect(readMoney(said)).toBe(2500);
    expect(stripPrice(said)).toBe("About 10 yards away from their back porch");
    expect(readMoney("back left corner, 10 feet from the fence")).toBeNull();
    expect(readMoney("it's for 12 ft")).toBeNull();
    expect(readMoney("I need a shed permit for 3000 Allenby Dr")).toBeNull();
    expect(readMoney("the job is 3000 Allenby Drive")).toBeNull();
    expect(readMoney("it costs 1,800")).toBe(1800);
    expect(readMoney("Back corner. The job is 2500.")).toBe(2500);
    expect(stripPrice("back left corner")).toBe("back left corner");
  });
  it("merges new answers over old and says back only what changed", () => {
    const before = { width: 8, depth: 10 };
    const after = mergeAnswers(before, { height: 7, width: undefined });
    expect(after).toEqual({ width: 8, depth: 10, height: 7 });
    expect(describeNew(before, after, "shed")).toBe("7 ft tall at the peak");
    expect(describeNew({}, { width: 5, depth: 8, height: 7 }, "shed")).toBe("5 by 8 feet, 7 ft tall at the peak");
  });
  it("knows a yes", () => {
    expect(isYes("looks good")).toBe(true);
    expect(isYes("yeah send it")).toBe(true);
    expect(isYes("move it left")).toBe(false);
    for (const t of ["Yes", "ok", "yep that works", "Looks good to me, thanks", "that\u2019s right", "yeah, let's do it", "Perfect!"]) expect(isYes(t)).toBe(true);
  });
  it("doesn't take a yes with a change attached for a yes", () => {
    for (const t of [
      "yeah but move it left 5 feet",
      "ok make it 8 feet tall",
      "yes, but closer to the house",
      "looks good except the height",
      "good, just move it to the right",
      "sure, 10 by 12 though",
      "yes wait no",
      "yeah not there",
    ])
      expect(isYes(t)).toBe(false);
  });
});
