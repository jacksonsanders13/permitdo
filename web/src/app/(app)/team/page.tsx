import { Notice, Panel, PanelEmpty, PanelHeader } from "@/components/ui/panel";
import { requireCompany } from "@/lib/company";
import { companyEntitlements } from "@/lib/plan";
import { InviteForm, RemoveMemberButton, RevokeInviteButton } from "./team-forms";

export const metadata = { title: "Team" };
export const instant = false;

/** Request time, for "not expired yet" (read once per request, outside render). */
const nowIso = () => new Date().toISOString();
const fmt = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });

export default async function TeamPage() {
  const { supabase, companyId, role, userId } = await requireCompany();
  const isQualifier = role === "qualifier";
  const [members, invites, plan] = await Promise.all([
    supabase.rpc("company_members", { p_company: companyId }),
    isQualifier
      ? supabase.from("member_invites").select("id, email, expires_at, created_at").is("accepted_at", null).is("revoked_at", null).gt("expires_at", nowIso()).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as { id: string; email: string; expires_at: string; created_at: string }[], error: null }),
    companyEntitlements(supabase, companyId),
  ]);
  if (members.error) throw new Error(members.error.message);
  const list = ((members.data ?? []) as { member_id: string; user_id: string; email: string; role: string; status: string; created_at: string }[]).filter((m) => m.status === "active");
  const open = invites.data ?? [];
  const used = list.length + open.length;

  return (
    <div className="flex max-w-[860px] flex-col gap-6">
      <div>
        <h1 className="display text-[40px] tracking-[-0.02em]">Team</h1>
        <p className="mt-2 max-w-xl text-ink-2">Office staff can set up jobs, upload documents and prepare packages. Only the license holder approves a package or a reply to the city.</p>
      </div>
      {!isQualifier ? <Notice>Only the license holder can invite or remove people</Notice> : null}

      <Panel>
        <PanelHeader title={`People (${used} of ${plan.seats} on ${plan.plan.name}${plan.isTrial ? " trial" : ""})`} />
        <ul className="divide-y divide-line border-t border-line">
          {list.map((m) => (
            <li key={m.member_id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div>
                <div className="text-sm font-medium">{m.email}{m.user_id === userId ? <span className="font-normal text-ink-2"> (you)</span> : null}</div>
                <div className="text-xs text-ink-2">{m.role === "qualifier" ? "License holder" : "Office staff"}, since {fmt(m.created_at)}</div>
              </div>
              {isQualifier && m.role !== "qualifier" ? <RemoveMemberButton memberId={m.member_id} email={m.email} /> : null}
            </li>
          ))}
        </ul>
      </Panel>

      {isQualifier ? (
        <Panel>
          <PanelHeader title="Invite office staff" />
          <div className="border-t border-line p-5">
            {used >= plan.seats ? <Notice className="mb-4">Your plan&apos;s seats are full. Upgrade under Billing to add more people.</Notice> : null}
            <InviteForm />
          </div>
          {open.length ? (
            <ul className="divide-y divide-line border-t border-line">
              {open.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div>
                    <div className="text-sm">{i.email}</div>
                    <div className="text-xs text-ink-2">Invited {fmt(i.created_at)}, expires {fmt(i.expires_at)}</div>
                  </div>
                  <RevokeInviteButton inviteId={i.id} />
                </li>
              ))}
            </ul>
          ) : (
            <PanelEmpty>No open invites</PanelEmpty>
          )}
        </Panel>
      ) : null}
    </div>
  );
}
