import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { AI_MODEL, aiClient } from "./client";

/**
 * City corrections (spec C11): split a comment letter into separate comments, and draft a reply to
 * each one from the job's confirmed facts only. The license holder edits and approves every reply;
 * engineering comments are flagged for a licensed engineer, never answered by the AI.
 */
export const REPLY_PROMPT_VERSION = "replies-2026-11-29.1";

const SplitSchema = z.object({
  comments: z.array(z.object({ discipline: z.string().nullable(), body: z.string() })),
  unreadable_reason: z.string().nullable(),
});

export async function splitCommentLetter(input: { bytes: Uint8Array; mime: string }) {
  const data = Buffer.from(input.bytes).toString("base64");
  const file =
    input.mime === "application/pdf"
      ? { type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data } }
      : { type: "image" as const, source: { type: "base64" as const, media_type: input.mime as "image/jpeg" | "image/png", data } };
  const res = await aiClient().beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system:
      "You split a Florida building department's plan review comment letter into its individual comments. Copy each comment's text exactly as written, in order. Set discipline to the reviewer discipline the letter gives (Building, Structural, Zoning...) or null. Skip letterhead, greetings and signatures. If the file can't be read, say why in unreadable_reason.",
    output_config: { effort: "medium", format: betaZodOutputFormat(SplitSchema) },
    messages: [{ role: "user", content: [file, { type: "text", text: "Split this comment letter into its comments." }] }],
  });
  if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("AI_UNPARSEABLE");
  return res.parsed_output;
}

const ReplySchema = z.object({
  reply: z.string(),
  needs_engineer: z.boolean(),
  needs_your_input: z.boolean(),
  facts_used: z.array(z.string()),
});
export type ReplyDraft = z.infer<typeof ReplySchema>;

export async function draftReply(input: { comment: string; discipline: string | null; facts: string }) {
  const res = await aiClient().beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: `You draft a reply to one building department plan review comment for a licensed window and door contractor in Miami-Dade or Broward County, Florida. The contractor is the applicant; they will edit and approve your draft before anything is sent.

Rules:
- Use only the job facts provided. Never invent product approvals, pressures, sizes, dates or document names. List the fact lines you relied on in facts_used, copied exactly.
- If the comment asks for something the facts don't answer, write a short reply that says what will be provided, set needs_your_input to true, and leave a clear placeholder like [attach revised NOA] for the contractor.
- If the comment needs engineering judgment (structural design, anchorage calculations, mullion design, sealed drawings, anything beyond the product approval's own tables), set needs_engineer to true and write the reply as what the engineer's letter will address. Do not do the engineering.
- Write plainly and briefly, the way a contractor answers a plans examiner: reference the comment, say what was changed or provided, and where in the resubmittal it is.`,
    output_config: { effort: "medium", format: betaZodOutputFormat(ReplySchema) },
    messages: [{ role: "user", content: `Comment${input.discipline ? ` (${input.discipline})` : ""}:\n${input.comment}\n\nJob facts:\n${input.facts}` }],
  });
  if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("AI_UNPARSEABLE");
  return res.parsed_output;
}
