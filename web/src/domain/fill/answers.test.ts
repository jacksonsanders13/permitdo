import { describe, expect, it } from "vitest";
import { parseAnswer, spokenDigits, spokenNumber } from "./answers";

describe("understanding answers", () => {
  it("reads spoken digits", () => {
    expect(spokenDigits("nine one nine five five five oh one two three")).toBe("9195550123");
    expect(spokenDigits("305-555-0123")).toBe("3055550123");
  });
  it("reads small spoken numbers", () => {
    expect(spokenNumber("twenty three")).toBe(23);
    expect(spokenNumber("about 125.5 square feet")).toBe(125.5);
    expect(spokenNumber("four")).toBe(4);
  });
  it.each([
    ["phone", "nine one nine 555 0123", "(919) 555-0123"],
    ["phone", "1-919-555-0123", "(919) 555-0123"],
    ["zip", "two seven six oh three", "27603"],
    ["state", "north carolina", "NC"],
    ["state", "nc", "NC"],
    ["money", "$18,450", "18,450.00"],
    ["money", "18 thousand", "18,000.00"],
    ["count", "four", "4"],
    ["yesno", "yeah it is", "yes"],
    ["yesno", "nope", "no"],
    ["email", "maria at example dot com", "maria@example.com"],
  ] as const)("%s: %s â†’ %s", (kind, raw, want) => {
    const r = parseAnswer(kind, raw);
    expect(r.ok && "value" in r ? r.value : null).toBe(want);
  });
  it("reads phone numbers back digit by digit", () => {
    const r = parseAnswer("phone", "3055550123");
    expect(r.ok && "readBack" in r ? r.readBack : "").toBe("3 0 5 5 5 5 0 1 2 3");
  });
  it("rejects what it can't use, and lets you skip", () => {
    expect(parseAnswer("phone", "555 0123").ok).toBe(false);
    expect(parseAnswer("zip", "three three").ok).toBe(false);
    expect(parseAnswer("yesno", "maybe").ok).toBe(false);
    expect(parseAnswer("text", "I don't know")).toEqual({ ok: true, skipped: true });
    expect(parseAnswer("text", "", true)).toEqual({ ok: true, skipped: true });
    expect(parseAnswer("text", "").ok).toBe(false);
  });
});
