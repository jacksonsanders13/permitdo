import type { ChatMessage } from "@/lib/nc/engine";

export type PlanCard = Extract<NonNullable<ChatMessage["card"]>, { kind: "plan" }>;

/** The newest drawing in a permit's chat with the work on it (the one that matches what was agreed last). */
export function latestPlan(messages: ChatMessage[]): PlanCard | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const c = messages[i].card;
    if (c?.kind === "plan" && (c.model.shed || c.model.fence)) return c;
  }
  return null;
}
