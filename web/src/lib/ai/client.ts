import "server-only";
import Anthropic from "@anthropic-ai/sdk";

/**
 * The one adapter between PermitDo and the AI provider (spec 0001 §3.4). Everything AI goes through
 * here, so the provider can be swapped without touching the domain.
 * Code decides, AI reads: nothing returned from here becomes a fact, a verdict or a deadline until a
 * person confirms it.
 */
export const AI_MODEL = "claude-opus-5-5";

export const aiConfigured = () => !!process.env.ANTHROPIC_API_KEY;

let client: Anthropic | null = null;
export function aiClient() {
  if (!aiConfigured()) throw new Error("AI_NOT_CONFIGURED");
  // The chat's reads are short: one retry, and give up after 30 seconds rather than hold the request.
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 30_000 });
  return client;
}

/** A user-facing reason for an AI failure, never the raw provider error. */
export function aiErrorMessage(e: unknown): string {
  if (e instanceof Error && e.message === "AI_NOT_CONFIGURED") return "AI reading isn't set up yet. Enter the values by hand for now.";
  if (e instanceof Anthropic.RateLimitError) return "The AI service is busy. Try again in a minute.";
  if (e instanceof Anthropic.BadRequestError) return "The AI couldn't read that file. Check it opens, or enter the values by hand.";
  if (e instanceof Anthropic.AuthenticationError) return "The AI key isn't valid. Check ANTHROPIC_API_KEY.";
  if (e instanceof Anthropic.APIConnectionError) return "Couldn't reach the AI service. Try again.";
  if (e instanceof Anthropic.APIError) return "The AI service had a problem. Try again, or enter the values by hand.";
  return "The AI couldn't read that file. Enter the values by hand.";
}
