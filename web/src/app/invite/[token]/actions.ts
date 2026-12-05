"use server";

import { done, failed, type ActionState } from "@/lib/action-state";
import { describeError, errorCode } from "@/lib/messages";
import { supabaseServer } from "@/lib/supabase/server";

export async function acceptInvite(_: ActionState, f: FormData): Promise<ActionState> {
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("accept_invite", { p_token: String(f.get("token") ?? "") });
  if (error) return failed(describeError(errorCode(error)) ?? "Couldn't accept the invite. Ask for a new one.");
  return done("You're on the team", "/permits", true);
}
