import Link from "next/link";
import { PendingBadge, VerdictBadge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Notice, Panel, PanelEmpty, PanelHeader } from "@/components/ui/panel";
import { requireCompany } from "@/lib/company";
import { todayInFlorida } from "@/lib/dates";
import { formatPhone } from "@/lib/sms/phone";
import { smsConfigured } from "@/lib/sms/send";
import { CompanyDetailsForm, InsuranceForm, LicenseForm, SmsForm, type CompanyDetails } from "./settings-forms";

export const metadata = { title: "License & insurance" };
// Per-user page (session required), so not an instant navigation. See jobs/[id]/page.tsx.
export const instant = false;

const fmt = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const kindName: Record<string, string> = { general_liability: "General liability", workers_comp: "Workers' comp", workers_comp_exemption: "Workers' comp exemption" };

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const { welcome } = await searchParams;
  const { supabase, role, companyId } = await requireCompany();
  const [licenses, insurance, sms, company] = await Promise.all([
    supabase.from("licenses").select("id, number, license_type, expires_on, verified_at").order("expires_on", { ascending: false }),
    supabase.from("insurance_certs").select("id, kind, expires_on").order("expires_on", { ascending: false }),
    supabase.rpc("my_sms", { p_company: companyId }),
    supabase.from("companies").select("address_line, city, state, zip, phone, email, qualifier_name").eq("id", companyId).maybeSingle<CompanyDetails>(),
  ]);
  const details = company.data ?? null;
  const detailsSet = !!details?.qualifier_name && !!details.address_line && !!details.phone;
  const mySms = ((sms.data ?? []) as { phone_e164: string | null; sms_opt_in: boolean; sms_opt_in_at: string | null }[])[0] ?? null;
  if (licenses.error) throw new Error(licenses.error.message);
  if (insurance.error) throw new Error(insurance.error.message);
  const today = todayInFlorida();
  const isQualifier = role === "qualifier";
  const license = licenses.data[0] ?? null;
  // Show the latest certificate of each kind; older ones are replaced, not failures (UTA re-test R-10).
  const latestByKind = [...new Map(insurance.data.map((i) => [i.kind, i])).values()];
  const replaced = insurance.data.length - latestByKind.length;
  const setUp = !!license && latestByKind.some((i) => i.kind === "general_liability");

  return (
    <div className="flex max-w-[960px] flex-col gap-6">
      <div>
        <h1 className="display text-[40px] tracking-[-0.02em]">License &amp; insurance</h1>
        {welcome && !setUp ? <p className="mt-2 max-w-xl text-ink-2">Your company is set up. Add your license and liability insurance next</p> : null}
      </div>
      {welcome && setUp ? (
        <Notice className="flex flex-wrap items-center justify-between gap-4">
          <span>You&apos;re set up. PermitDo will verify your license with the state, and you don&apos;t need to wait to start</span>
          <Link href="/jobs" className={buttonVariants({ intent: "primary" })}>Create your first job</Link>
        </Notice>
      ) : null}
      {!isQualifier ? <Notice>Only the license holder can change these</Notice> : null}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="Contractor license" />
          {license ? (
            <div className="flex items-start justify-between gap-3 border-y border-line px-5 py-4">
              <div>
                <div className="font-semibold">{license.license_type} {license.number}</div>
                <div className="num text-xs text-ink-2">Expires {fmt(license.expires_on)}{license.verified_at ? `, verified with DBPR ${fmt(license.verified_at)}` : ""}</div>
              </div>
              {license.expires_on < today ? <VerdictBadge outcome="fail" /> : license.verified_at ? <VerdictBadge outcome="pass" /> : <PendingBadge label="PermitDo verifying" />}
            </div>
          ) : (
            <PanelEmpty>No license yet. PermitDo checks it against the state&apos;s DBPR record before any package can be approved</PanelEmpty>
          )}
          {isQualifier ? <div className="p-5"><LicenseForm current={license} /></div> : null}
        </Panel>

        <Panel>
          <PanelHeader title="Insurance" />
          {latestByKind.length ? (
            <ul className="divide-y divide-line border-y border-line">
              {latestByKind.map((i) => (
                <li key={i.id} className="flex items-start justify-between gap-3 px-5 py-4">
                  <div>
                    <div className="font-semibold">{kindName[i.kind] ?? i.kind}</div>
                    <div className="num text-xs text-ink-2">Expires {fmt(i.expires_on)}</div>
                  </div>
                  <VerdictBadge outcome={i.expires_on < today ? "fail" : "pass"} />
                </li>
              ))}
              {replaced ? <li className="px-5 py-3 text-xs text-ink-2">{replaced} older {replaced === 1 ? "certificate" : "certificates"} replaced by newer ones</li> : null}
            </ul>
          ) : (
            <PanelEmpty>No certificates yet. General liability is required</PanelEmpty>
          )}
          {isQualifier ? <div className="p-5"><InsuranceForm /></div> : null}
        </Panel>

        <Panel>
          <PanelHeader title="Company details" />
          <p className="border-t border-line px-5 pt-4 text-sm text-ink-2">
            {detailsSet ? "Printed on the permit applications PermitDo fills in for you" : "Permit applications ask for these. Add them so PermitDo can fill them in"}
          </p>
          {isQualifier ? (
            <div className="p-5"><CompanyDetailsForm current={details} /></div>
          ) : (
            <p className="px-5 py-4 text-sm text-ink">
              {[details?.qualifier_name, details?.address_line, [details?.city, details?.state, details?.zip].filter(Boolean).join(" "), details?.phone].filter(Boolean).join(", ") || "Not entered yet"}
            </p>
          )}
        </Panel>

        <Panel>
          <PanelHeader title="Text reminders" />
          <p className="border-t border-line px-5 pt-4 text-sm text-ink-2">
            {mySms?.sms_opt_in && mySms.phone_e164
              ? `On for ${formatPhone(mySms.phone_e164)}${mySms.sms_opt_in_at ? ` since ${fmt(mySms.sms_opt_in_at)}` : ""}. Email reminders go out either way`
              : "Off. Deadline reminders come by email; add your mobile number to get them by text too"}
          </p>
          {!smsConfigured() ? <p className="px-5 pt-2 text-xs text-ink-2">Texting isn&apos;t set up on this server yet. Your choice is saved and texts start once it is</p> : null}
          <div className="p-5"><SmsForm phone={mySms?.phone_e164 ? formatPhone(mySms.phone_e164) : null} optedIn={!!mySms?.sms_opt_in} /></div>
        </Panel>
      </div>
    </div>
  );
}
