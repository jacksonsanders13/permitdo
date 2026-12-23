import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const ai = vi.hoisted(() => ({ read: vi.fn(), answer: vi.fn() }));
vi.mock("./ai", () => ({
  readMessageAI: ai.read,
  answerQuestionAI: ai.answer,
  readPlacementAI: vi.fn(async () => null),
}));

import { step, type RequestRow } from "./engine";
import { parseAddress, postalCity } from "./gis";

describe("the postal city outside town limits", () => {
  it("comes from the owner's mailing address only when it's the house itself", () => {
    expect(postalCity("12713 WATERMAN DR", "RALEIGH NC 27614-8002", "12713 WATERMAN DR")).toBe("RALEIGH");
    expect(postalCity("PO BOX 12", "CARY NC 27511", "12713 WATERMAN DR")).toBe("");
    expect(postalCity("12713 WATERMAN DR", "", "12713 WATERMAN DR")).toBe("");
  });
});

describe("reading the address", () => {
  it("doesn't take the size for the house number", () => {
    expect(parseAddress("10 by 12 shed at 4605 Westminster Dr, 9 feet tall")).toMatchObject({ number: "4605", street: "WESTMINSTER DR" });
    expect(parseAddress("I need a shed permit for 3000 Allenby Dr. Raleigh")).toMatchObject({ number: "3000", street: "ALLENBY DR" });
    expect(parseAddress("1518 Fayetteville St")).toMatchObject({ number: "1518", street: "FAYETTEVILLE ST" });
    expect(parseAddress("200 W Lane St")).toMatchObject({ number: "200" });
  });
});

const empty = { street_number: null, street_name: null, street_type: null, permit_type: null, width_ft: null, length_ft: null, height_ft: null, fence_style: null, location: null, job_value_dollars: null, question: null };

function asking(id: string, answers = {}): RequestRow {
  return { id: "r1", company_id: "c1", title: "Shed", permit_type: "shed", address: "1 Test St", jurisdiction: "RALEIGH", parcel: null, lot: null, state: { step: "ask", type: "shed", ask: id, answers }, messages: [], status: "chatting" };
}

describe("side questions mid-chat", () => {
  beforeEach(() => {
    ai.read.mockReset();
    ai.answer.mockReset();
  });

  it("answers a question asked instead of a location, and asks again without saving it as the location", async () => {
    ai.read.mockResolvedValue({ ...empty, question: "can it go closer than 5 feet to the fence?" });
    ai.answer.mockResolvedValue("Not on this lot: it needs 5 ft from side lot lines (Raleigh UDO Sec. 6.7.2, Table F).");
    const r = await step(asking("location", { width: 8, depth: 10, height: 8 }), "can it go closer than 5 feet to the fence?", "typed");
    const last = r.messages.at(-1)!;
    expect(last.text).toContain("needs 5 ft from side lot lines");
    expect(last.text).toContain("Where on the lot");
    expect(r.state.answers.location).toBeUndefined();
    expect(r.state.ask).toBe("location");
    // the answer is built from the rule code's facts
    const facts: string[] = ai.answer.mock.calls[0][2];
    expect(facts.join("\n")).toContain("A shed of 150 sq ft or less");
  });

  it("doesn't take a spot asked about as the spot chosen", async () => {
    ai.read.mockResolvedValue({ ...empty, question: "can I put it in the front yard?", location: "front yard" });
    ai.answer.mockResolvedValue("No. A shed has to be at or behind the front wall of the house (Raleigh UDO Sec. 6.7.2).");
    const r = await step(asking("location", { width: 8, depth: 10, height: 8 }), "can I put it in the front yard?", "typed");
    expect(r.state.answers.location).toBeUndefined();
    expect(r.messages.at(-1)!.text).toMatch(/^No\. A shed has to be .* Where on the lot/);
  });

  it("takes extra details said alongside the answer and skips those questions", async () => {
    ai.read.mockResolvedValue({ ...empty, width_ft: 8, length_ft: 10, height_ft: 7 });
    const r = await step(asking("size"), "8 by 10, and it's seven feet tall at the peak", "typed");
    expect(r.state.answers).toMatchObject({ width: 8, depth: 10, height: 7 });
    expect(r.state.ask).toBe("location");
    expect(r.messages.at(-1)!.text).toMatch(/^Got it: 8 by 10 feet, 7 ft tall at the peak\. Where on the lot/);
    expect(ai.answer).not.toHaveBeenCalled();
  });

  it("doesn't read a change like 'make it 6 feet' as the job's price", async () => {
    ai.read.mockResolvedValue(null);
    const r = await step(asking("value", { width: 8, depth: 10, height: 8, location: "back left" }), "make it 6 feet", "typed");
    expect(r.state.answers.valueCents).toBeUndefined();
    expect(r.state.answers.height).toBe(6);
    expect(r.state.ask).toBe("value");
    expect(r.messages.at(-1)!.text).toMatch(/^Got it: 6 ft tall at the peak\. What's the job worth/);
  });

  it("still works with no AI: short answers use the built-in reader", async () => {
    ai.read.mockResolvedValue(null);
    const r = await step(asking("height", { width: 8, depth: 10 }), "8 ft", "typed");
    expect(r.state.answers.height).toBe(8);
    expect(r.messages.at(-1)!.text).toMatch(/^Got it: 8 ft tall at the peak\. Where on the lot/);
    expect(ai.read).not.toHaveBeenCalled();
  });
});

describe("a yes with a change attached, at the plan", () => {
  beforeEach(() => {
    ai.read.mockReset();
    ai.answer.mockReset();
    ai.read.mockResolvedValue(null);
  });

  // 80 x 150 ft lot, house 25 ft back, a 10 x 12 shed in the open middle of the backyard (left-right is measured from the lot's middle)
  const rect = { u0: -5, u1: 5, v0: 110, v1: 122 };
  const reviewing = (): RequestRow => ({
    ...asking("value", { width: 10, depth: 12, height: 10, location: "middle of the backyard", valueCents: 250000 }),
    parcel: { pin: "1", address: "1 TEST ST", city: "RALEIGH", zip: "27603", owner: "TEST", acres: 0.28, zoning: null } as unknown as RequestRow["parcel"],
    lot: {
      ring: [{ x: 0, y: 0 }, { x: 80, y: 0 }, { x: 80, y: 150 }, { x: 0, y: 150 }],
      streets: [{ name: "TEST ST", path: [{ x: -100, y: -25 }, { x: 200, y: -25 }] }],
      buildings: [[{ x: 18, y: 25 }, { x: 62, y: 25 }, { x: 62, y: 72 }, { x: 18, y: 72 }]],
      siteStreet: "TEST",
    },
    state: { step: "review", type: "shed", answers: { width: 10, depth: 12, height: 10, location: "middle of the backyard", valueCents: 250000 }, rect },
  });

  it("moves the shed and keeps the permit open", async () => {
    const r = await step(reviewing(), "yeah but move it left 5 feet", "typed");
    expect(r.state.step).toBe("review");
    expect(r.status).toBe("chatting");
    expect(r.state.rect).toMatchObject({ u0: -10, u1: 0 });
  });

  it("changes the height and keeps the permit open", async () => {
    const r = await step(reviewing(), "ok make it 8 feet tall", "typed");
    expect(r.state.step).toBe("review");
    expect(r.state.answers.height).toBe(8);
  });

  it("asks again when the change isn't clear", async () => {
    const r = await step(reviewing(), "yes but not like that", "typed");
    expect(r.state.step).toBe("review");
    expect(r.messages.at(-1)!.text).toContain("tell me what to change");
  });

  it("still finishes on a plain yes", async () => {
    const r = await step(reviewing(), "yeah looks good, thanks", "typed");
    expect(r.state.step).toBe("done");
    expect(r.status).toBe("ready");
  });
});
