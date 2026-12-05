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

const JobSchema = z.object({
  street_number: z.string().nullable(),
  street_name: z.string().nullable(),
  street_type: z.string().nullable(),
  permit_type: z.enum(["fence", "shed", "other"]).nullable(),
});

export async function readJobAI(companyId: string, text: string) {
  if (!aiConfigured() || !(await claimAiCall(companyId, "read_document"))) return null;
  try {
    const r = await aiClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 400,
      system: "A contractor in Wake County, North Carolina describes a job. Pull out the job's street address (number, street name, street type like St or Rd) and what the permit is for. Use null for anything not said. Don't invent an address.",
      output_config: { format: betaZodOutputFormat(JobSchema) },
      messages: [{ role: "user", content: text.slice(0, 1000) }],
    });
    return r.parsed_output ?? null;
  } catch (e) {
    console.warn("readJobAI failed", e instanceof Error ? e.message : e);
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
      max_tokens: 300,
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
