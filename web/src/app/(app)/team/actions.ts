"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { done, failed, type ActionState } from "@/lib/action-state";
import { requireCompany } from "@/lib/company";
import { emailConfigured, sendEmail } from "@/lib/email/send";
import { teamInvite } from "@/lib/email/templates";
import { describeError, errorCode } from "@/lib/messages";
import { companyEntitlements } from "@/lib/plan";
import { supabaseAdmin } from "@/lib/supabase/admin";

type Prev = ActionState;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const site = () => (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

/**
 * The license holder invites office staff by email. The link carries a random token; only its
 * SHA-256 is stored, so a database read can't be turned into a working invite. Seats follow the plan.
 */
export async function inviteMember(_: Prev, f: FormData): Promise<ActionState> {
  const email = str(f, "email").toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return failed("Enter a valid email address.");
  const { supabase, companyId, companyName, role, userId } = await requireCompany();
  if (role !== "qualifier") return failed(describeError("NOT_QUALIFIER")!);

  const plan = await companyEntitlements(supabase, companyId);
  const [{ data: members }, { data: invites }] = await Promise.all([
    supabase.rpc("company_members", { p_company: companyId }),
    supabase.from("member_invites").select("id, email").is("accepted_at", null).is("revoked_at", null).gt("expires_at", new Date().toISOString()),
  ]);
  const active = ((members ?? []) as { email: string; status: string }[]).filter((m) => m.status === "active");
  if (active.some((m) => m.email.toLowerCase() === email)) return failed("That person is already on your team.");
  if (active.length + (invites?.length ?? 0) >= plan.seats) {
    return failed(`Your ${plan.plan.name} plan includes ${plan.seats} user${plan.seats === 1 ? "" : "s"}. Upgrade under Billing to add more.`);
  }

  const token = randomBytes(24).toString("base64url");
  const sha = createHash("sha256").update(token).digest("hex");
  const admin = supabaseAdmin();
  // Re-inviting the same email replaces the earlier open invite.
  await admin.from("member_invites").update({ revoked_at: new Date().toISOString() }).eq("company_id", companyId).ilike("email", email).is("accepted_at", null).is("revoked_at", null);
  const { error } = await admin.from("member_invites").insert({ company_id: companyId, email, token_sha256: sha, invited_by: userId });
  if (error) return failed(describeError(errorCode(error)) ?? "Couldn't create the invite. Try again.");

  const link = `${site()}/invite/${token}`;
  const { data: me } = await supabase.auth.getUser();
  if (emailConfigured()) {
    const mail = teamInvite({ companyName, inviterEmail: me.user?.email ?? "Your license holder", token });
    const sent = await sendEmail({ to: email, ...mail, template: "team_invite", dedupeKey: `invite:${sha}`, companyId, replyTo: me.user?.email ?? undefined });
    revalidatePath("/team");
    if (sent === "sent") return done(`Invite sent to ${email}`);
  }
  revalidatePath("/team");
  // No email service (or it failed): hand the link to the license holder to send themselves.
  return done(`Invite created. Send ${email} this link (it works for 7 days): ${link}`);
}

export async function revokeInvite(_: Prev, f: FormData): Promise<ActionState> {
  const { supabase } = await requireCompany();
  const { error } = await supabase.rpc("revoke_invite", { p_invite: str(f, "invite_id") });
  if (error) return failed(describeError(errorCode(error)) ?? "Couldn't cancel the invite.");
  revalidatePath("/team");
  return done("Invite canceled");
}

export async function removeMember(_: Prev, f: FormData): Promise<ActionState> {
  const { supabase } = await requireCompany();
  const { error } = await supabase.rpc("remove_member", { p_member: str(f, "member_id") });
  if (error) return failed(describeError(errorCode(error)) ?? "Couldn't remove them.");
  revalidatePath("/team");
  return done("Removed from your team");
}
