"use server";

import { done, failed, type ActionState } from "@/lib/action-state";
import { supabaseServer } from "@/lib/supabase/server";

export async function createCompany(_: ActionState, formData: FormData): Promise<ActionState> {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return failed("Enter your company's name.");
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("create_company", { p_name: name });
  if (error) return failed("Couldn't create the company. Try again.");
  // Full page load into the app layout; a client-side redirect across layouts stalls in Next 16 dev.
  return done(undefined, "/settings?welcome=1", true);
}
