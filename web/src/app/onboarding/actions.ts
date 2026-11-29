"use server";

import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { errorCode } from "@/lib/messages";

export async function createCompany(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) redirect("/onboarding?error=INVALID_INPUT");
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc("create_company", { p_name: name });
  if (error) redirect(`/onboarding?error=${errorCode(error)}`);
  redirect("/settings?welcome=1");
}
