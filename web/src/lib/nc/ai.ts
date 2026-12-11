import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { PlacementIntent } from "@/domain/nc/placement";
import { aiClient, aiConfigured } from "@/lib/ai/client";
import { claimAiCall } from "@/lib/ai/usage";

/**
 * Claude reads loose wording that the keyword readers miss: an address said oddly, or "tuck it behind
 * the garage on the side away from the road". It only turns words into structured fields; code then
 * looks the address up and decides where the structure legally goes. Optional: without a key, or when
 * the daily AI allowance is used up, the keyword readers handle it.
 */
const MODEL = "claude-sonnet-5-5";

const MessageSchema = z.object({
  street_number: z.string().nullable(),
  street_name: z.string().nullable(),
  street_type: z.string().nullable(),
  permit_type: z.enum(["fence", "shed", "other"]).nullable(),
  width_ft: z.number().nullable(),
  length_ft: z.number().nullable(),
  height_ft: z.number().nullable(),
  fence_style: z.enum(["privacy", "picket", "chain_link", "other"]).nullable(),
  location: z.string().nullable(),
  job_value_dollars: z.number().nullable(),
  question: z.string().nullable(),
});
export type MessageRead = z.infer<typeof MessageSchema>;

/**
 * Everything one chat message says about the job, so nothing the contractor already said is asked
 * again. `asking` is the question the chat just asked, so a bare "8" can be read as its answer.
 */
export async function readMessageAI(companyId: string, text: string, ctx: { type?: "fence" | "shed"; asking?: string } = {}): Promise<MessageRead | null> {
  if (!aiConfigured() || !(await claimAiCall(companyId, "read_document"))) return null;
  const context = [ctx.type ? `The job is a ${ctx.type}.` : "", ctx.asking ? `The chat just asked: "${ctx.asking}"` : ""].filter(Boolean).join(" ");
  try {
    const r = await aiClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 3000,
      system: [
        "A contractor in Wake County, North Carolina is describing a fence or shed job in a permit chat, often by voice, so words may run together. Pull out every detail the message actually says. Use null for anything not said; never guess or fill in typical values.",
        "- Address: house number, street name, street type (St, Rd, Dr). Don't invent one.",
        "- permit_type: fence or shed (sheds include storage buildings, outbuildings, workshops, playhouses); other for anything else.",
        "- Shed size in feet: width_ft is side to side (\"wide\"), length_ft is front to back (\"long\", \"deep\"). \"10 by 12\" means width 10, length 12. Convert inches and yards to feet.",
        "- height_ft: a shed's height at the peak, or a fence's height.",
        "- fence_style: privacy (solid wood or vinyl boards), picket (spaced boards, rail, aluminum, ornamental), chain_link, or other.",
        "- location: where on the lot it goes, in the contractor's own words, short (\"back left corner\", \"30 feet from the back porch\", \"around the backyard\").",
        "- job_value_dollars: what the job costs or is worth.",
        "- question: if the contractor asks something they want to know (\"can it go closer to the fence?\", \"do I need a building permit?\", \"how far from the house does it have to be?\"), that question in their words. A request to change the plan (\"can you move it left 5 feet\", \"make it taller\") is not a question; use null.",
        "Fill job details only from things the contractor states, not from a question they ask: in \"can I put it in the front yard?\" the location is null.",
        "Read a bare answer as the answer to the question just asked.",
      ].join("\n"),
      output_config: { format: betaZodOutputFormat(MessageSchema) },
      messages: [{ role: "user", content: `${context}\n\nMessage: ${text.slice(0, 1000)}`.trim() }],
    });
    if (!r.parsed_output) console.warn("readMessageAI empty", { stop: r.stop_reason });
    return r.parsed_output ?? null;
  } catch (e) {
    console.warn("readMessageAI failed", e instanceof Error ? e.message : e);
    return null;
  }
}

const AnswerSchema = z.object({
  answer: z.string(),
  covered: z.boolean(),
});

/**
 * Answers a contractor's side question from the facts PermitDo's own rule code produced, and nothing
 * else. When the facts don't cover it, says so rather than guessing.
 */
export async function answerQuestionAI(companyId: string, question: string, facts: string[]): Promise<string | null> {
  if (!aiConfigured() || !(await claimAiCall(companyId, "draft_reply"))) return null;
  try {
    const r = await aiClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 4000,
      system: [
        "You answer a contractor's question inside PermitDo, a permit chat for fences and sheds in Wake County, NC. Each job is under one town's rules; the facts say which.",
        "Use ONLY the facts below. Don't add rules, numbers, fees, timelines, phone numbers or advice that aren't in them, and don't apply one town's rules to another. If the facts don't answer it, set covered to false and say plainly that PermitDo doesn't check that, and that the town's zoning staff can answer it.",
        "Write one to three short plain sentences, like a knowledgeable coworker. Give the number and the UDO section when there is one. No markdown, no lists, no greeting, no exclamation marks.",
        "",
        "FACTS:",
        ...facts.map((f) => `- ${f}`),
      ].join("\n"),
      output_config: { format: betaZodOutputFormat(AnswerSchema) },
      messages: [{ role: "user", content: question.slice(0, 500) }],
    });
    const answer = r.parsed_output?.answer.trim();
    if (!answer) console.warn("answerQuestionAI empty", { stop: r.stop_reason, usage: r.usage?.output_tokens });
    return answer || null;
  } catch (e) {
    console.warn("answerQuestionAI failed", e instanceof Error ? e.message : e);
    return null;
  }
}

const PlacementSchema = z.object({
  depth: z.enum(["back", "middle", "front"]).nullable(),
  lateral: z.enum(["left", "right", "center"]).nullable(),
  near_road: z.boolean(),
  from_rear_ft: z.number().nullable(),
  from_left_ft: z.number().nullable(),
  from_right_ft: z.number().nullable(),
});

export async function readPlacementAI(companyId: string, text: string): Promise<PlacementIntent | null> {
  if (!aiConfigured() || !(await claimAiCall(companyId, "read_document"))) return null;
  try {
    const r = await aiClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 2000,
      system:
        "A contractor says where a shed goes on a house lot. Left and right are as seen standing in the street looking at the house. Turn it into fields: depth (back/middle/front of the lot), lateral (left/right/center), near_road (true if they want it close to a road), and any distances in feet from the rear, left or right lot lines that they actually said. Use null when not said; don't guess distances.",
      output_config: { format: betaZodOutputFormat(PlacementSchema) },
      messages: [{ role: "user", content: text.slice(0, 600) }],
    });
    const p = r.parsed_output;
    if (!p) return null;
    return { depth: p.depth, lateral: p.lateral, nearRoad: p.near_road, fromRear: p.from_rear_ft, fromLeft: p.from_left_ft, fromRight: p.from_right_ft };
  } catch (e) {
    console.warn("readPlacementAI failed", e instanceof Error ? e.message : e);
    return null;
  }
}
