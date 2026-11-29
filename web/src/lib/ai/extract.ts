import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { AI_MODEL, aiClient } from "./client";

/**
 * Reads a product approval (NOA / FL approval) or a wind calc / opening list and proposes facts.
 * Every proposed value carries the page and a short quote it came from, so a person can check it
 * against the document before confirming (spec C3, C4). Values the document doesn't state are null.
 * Bump PROMPT_VERSION whenever the prompt or schema changes; it is stored on every proposed field.
 */
export const PROMPT_VERSION = "extract-2026-11-29.1";

const evidence = { page: z.number().int().nullable(), quote: z.string().nullable() };

const ApprovalSchema = z.object({
  source: z.enum(["miami_dade_noa", "fl_pa"]),
  number: z.string(),
  revision: z.string().nullable(),
  manufacturer: z.string().nullable(),
  product_name: z.string().nullable(),
  expires_on: z.string().nullable(),
  hvhz_approved: z.boolean().nullable(),
  code_edition_year: z.number().int().nullable(),
  ...evidence,
});
const RowSchema = z.object({
  approval_number: z.string(),
  label: z.string(),
  max_width_in: z.number().nullable(),
  max_height_in: z.number().nullable(),
  rated_pos_psf: z.number().nullable(),
  rated_neg_psf: z.number().nullable(),
  mullion_covered: z.boolean().nullable(),
  glazing: z.string().nullable(),
  anchoring_ref: z.string().nullable(),
  ...evidence,
});
const OpeningSchema = z.object({
  mark: z.string(),
  opening_type: z.string().nullable(),
  width_text: z.string().nullable(),
  height_text: z.string().nullable(),
  unit_count: z.number().int().nullable(),
  required_pos_psf: z.number().nullable(),
  required_neg_psf: z.number().nullable(),
  ...evidence,
});
export const ExtractionSchema = z.object({
  approvals: z.array(ApprovalSchema),
  rows: z.array(RowSchema),
  openings: z.array(OpeningSchema),
  unreadable_reason: z.string().nullable(),
});
export type Extraction = z.infer<typeof ExtractionSchema>;

const SYSTEM = `You read building-permit documents for licensed window and door contractors in Miami-Dade and Broward County, Florida, and copy facts out of them into a form. A person checks every value you return against the document before it is used, and separate code (not you) decides whether anything passes. Your job is accurate copying, not judgment.

Rules:
- Copy only what the document states. Never compute, estimate, convert between units, or fill a gap from general knowledge. If a value isn't printed, return null.
- For every item, give the 1-based PDF page it came from and a short verbatim quote (under 120 characters) that shows the value.
- Product approvals: a Miami-Dade Notice of Acceptance (NOA, numbers like 24-0312.05) is source "miami_dade_noa"; a Florida Product Approval (numbers like FL12345, with revisions like R3) is "fl_pa". expires_on is the expiration date as YYYY-MM-DD. hvhz_approved is true only if the document says the product is approved for the High-Velocity Hurricane Zone. code_edition_year is the Florida Building Code edition year the approval was issued under.
- Rows: NOAs rate products in tables whose design pressure depends on size, glass and anchoring. Return one row per table row the document lists, with a label a contractor would recognize (table name or number, glass type, anchor type). Sizes are in inches. Design pressures are in psf; give the negative pressure as a positive number (its magnitude). mullion_covered is true only if the document explicitly covers mulled units or a mullion for that row.
- Openings (wind calcs, opening schedules, plans): one item per opening mark as printed (W1, D2). Keep sizes as written (like "37 1/2"). Required pressures in psf, negative as a positive number.
- Return empty lists for things the document doesn't contain. If the file can't be read at all, say why in unreadable_reason.`;

export async function extractDocument(input: { bytes: Uint8Array; mime: string; kind: string; fileName: string }): Promise<Extraction> {
  const data = Buffer.from(input.bytes).toString("base64");
  const file =
    input.mime === "application/pdf"
      ? { type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data } }
      : { type: "image" as const, source: { type: "base64" as const, media_type: input.mime as "image/jpeg" | "image/png", data } };
  const what = input.kind === "noa" || input.kind === "fl_approval" ? "a product approval. Extract its approvals and every rating row." : "a wind calc, opening schedule or plan. Extract every opening.";

  const response = await aiClient().beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM,
    output_config: { effort: "high", format: betaZodOutputFormat(ExtractionSchema) },
    messages: [{ role: "user", content: [file, { type: "text", text: `This file is "${input.fileName}", uploaded as ${what}` }] }],
  });
  if (response.stop_reason === "refusal") throw new Error("AI_REFUSED");
  if (!response.parsed_output) throw new Error("AI_UNPARSEABLE");
  return response.parsed_output;
}
