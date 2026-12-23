import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { whatToSay } from "./service-prep";
import type { ChatMessage, RequestRow } from "./nc/engine";

const m = (role: ChatMessage["role"], text: string, card?: ChatMessage["card"]): ChatMessage => ({ id: text, role, text, at: "", card });
const at = (step: RequestRow["state"]["step"], messages: ChatMessage[]) => ({ state: { step, answers: {} }, messages });

describe("what the contractor hears from the prep", () => {
  it("passes on only the new questions", () => {
    expect(whatToSay(at("ask", [m("assistant", "old"), m("user", "8 by 10"), m("assistant", "How tall?")]), 1)).toEqual({ message: "How tall?", status: "needs_info" });
  });
  it("lists choices, since there are no buttons in a message", () => {
    expect(whatToSay(at("pick_parcel", [m("assistant", "Which one?", { kind: "choices", options: ["12 Oak St, Cary", "12 Oak St, Apex"] })]), 0).message).toBe("Which one?\n1. 12 Oak St, Cary\n2. 12 Oak St, Apex");
  });
  it("hands a lot it can't do to a person without bothering the contractor", () => {
    expect(whatToSay(at("stopped", [m("assistant", "Not covered yet")]), 0)).toEqual({ message: null, status: "preparing" });
  });
  it("never tells them to download or file anything", () => {
    const r = whatToSay(at("done", [m("assistant", "Your permit is ready in Plans, download it")]), 0);
    expect(r.status).toBe("preparing");
    expect(r.message).not.toMatch(/download|Plans/);
  });
});
