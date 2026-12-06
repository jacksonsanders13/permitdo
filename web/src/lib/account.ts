import "server-only";
import { cancelSubscriptionNow, stripeConfigured } from "./stripe";
import { supabaseAdmin } from "./supabase/admin";

/**
 * Deletes a login for good, from Settings. A license holder takes the company with them: the
 * Contractor Pro subscription is canceled first (if that fails, nothing is deleted, so nobody is
 * charged for a company that's gone), then its stored files, then everything it owns (purge_company),
 * then the login. Office staff remove only their own login. The audit log keeps its rows.
 */
export async function deleteAccount(userId: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const db = supabaseAdmin();
  const { data: memberships, error } = await db.from("members").select("company_id, role").eq("user_id", userId);
  if (error) return { ok: false, message: "Couldn't delete the account. Try again." };
  const owned = (memberships ?? []).filter((m) => m.role === "qualifier").map((m) => m.company_id as string);

  for (const companyId of owned) {
    const { data: co } = await db.from("companies").select("stripe_subscription_id, plan_status").eq("id", companyId).maybeSingle();
    if (co?.stripe_subscription_id && co.plan_status !== "canceled") {
      if (!stripeConfigured()) return { ok: false, message: "Your plan couldn't be canceled, so nothing was deleted. Contact PermitDo." };
      try {
        await cancelSubscriptionNow(co.stripe_subscription_id);
      } catch (e) {
        console.error("account deletion: cancel failed", companyId, e instanceof Error ? e.message : e);
        return { ok: false, message: "Your Contractor Pro plan couldn't be canceled, so nothing was deleted. Try again in a minute." };
      }
    }
  }

  for (const companyId of owned) {
    await removeFolder(companyId).catch((e) => console.error("account deletion: files", companyId, e instanceof Error ? e.message : e));
    const { error: purgeError } = await db.rpc("purge_company", { p_company: companyId });
    if (purgeError) {
      console.error("account deletion: purge failed", companyId, purgeError.message);
      return { ok: false, message: "Couldn't delete the company. Try again, or contact PermitDo." };
    }
  }

  const { error: userError } = await db.auth.admin.deleteUser(userId);
  if (userError) {
    console.error("account deletion: login", userError.message);
    return { ok: false, message: "Your company was deleted, but the login couldn't be. Contact PermitDo to finish." };
  }
  return { ok: true };
}

/** Storage has no recursive delete: remove each level's files, then recurse into folders. */
async function removeFolder(prefix: string) {
  const bucket = supabaseAdmin().storage.from("job-files");
  const { data, error } = await bucket.list(prefix, { limit: 1000 });
  if (error || !data?.length) return;
  const files = data.filter((x) => x.id).map((x) => `${prefix}/${x.name}`);
  if (files.length) await bucket.remove(files);
  for (const dir of data.filter((x) => !x.id)) await removeFolder(`${prefix}/${dir.name}`);
}
