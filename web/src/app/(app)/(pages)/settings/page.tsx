import { Notice, Panel, PanelHeader } from "@/components/ui/panel";
import { countyLabel, tradeLabel } from "@/domain/company-profile";
import { PermissionStatus } from "@/components/permission";
import { requireCompany } from "@/lib/company";
import { liveAuthorization } from "@/lib/service";
import { CompanyDetailsForm, DeleteAccount, LicenseForm, PasswordForm, SignOutButton, SignOutEverywhere, VoicePreference, WorkForm, type CompanyDetails } from "./settings-forms";

export const metadata = { title: "Settings" };
// Per-user page (session required), so not an instant navigation.
export const instant = false;

const fmt = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

const SECTIONS = [
  ["account", "Account"],
  ["company", "Company"],
  ["license", "License"],
  ["permission", "Permission to file"],
  ["work", "Your work"],
  ["preferences", "Preferences"],
  ["delete", "Delete account"],
] as const;

const PROVIDER: Record<string, string> = { google: "Google", apple: "Apple" };

/** Everything that's set once and changed now and then, on one page with a short index on the left. */
export default async function SettingsPage() {
  const { supabase, role, companyId } = await requireCompany();
  const [licenses, company, me, auth] = await Promise.all([
    supabase.from("licenses").select("id, number, license_type, expires_on").order("expires_on", { ascending: false }),
    supabase.from("companies").select("name, address_line, city, state, zip, phone, email, qualifier_name, trades, service_counties").eq("id", companyId).maybeSingle<CompanyDetails & { trades: string[]; service_counties: string[] }>(),
    supabase.auth.getUser(),
    liveAuthorization(supabase, companyId),
  ]);
  if (licenses.error) throw new Error(licenses.error.message);
  const details = company.data ?? null;
  const isQualifier = role === "qualifier";
  const license = licenses.data[0] ?? null;
  const user = me.data.user;
  const providers = (user?.app_metadata?.providers as string[] | undefined) ?? [];
  const hasPassword = providers.includes("email") || !providers.length;
  const otherSignIns = providers.filter((p) => p !== "email").map((p) => PROVIDER[p] ?? p);

  return (
    <div className="grid max-w-[1040px] gap-8 lg:grid-cols-[160px_minmax(0,1fr)]">
      <div className="lg:col-span-2">
        <div className="flex items-center justify-between gap-4">
          <h1 className="display text-[48px]">Settings</h1>
          <SignOutButton />
        </div>
        {!isQualifier ? <Notice className="mt-4">Only the license holder can change the company, license and work settings</Notice> : null}
      </div>

      <nav aria-label="Settings sections" className="hidden lg:block">
        <ul className="sticky top-10 flex flex-col gap-1 text-[15px]">
          {SECTIONS.map(([id, label]) => (
            <li key={id}><a href={`#${id}`} className="flex h-9 items-center rounded-lg px-3 text-ink-2 transition-colors hover:bg-surface hover:text-ink">{label}</a></li>
          ))}
        </ul>
      </nav>

      <div className="flex min-w-0 flex-col gap-6">
        <Panel id="account" className="scroll-mt-6">
          <PanelHeader title="Account" />
          <div className="flex flex-col gap-6 px-5 pt-1 pb-5">
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[15px]">
              <dt className="text-ink-2">Email</dt>
              <dd className="min-w-0 truncate">{user?.email}</dd>
              {otherSignIns.length ? (
                <>
                  <dt className="text-ink-2">Signs in with</dt>
                  <dd>{otherSignIns.join(", ")}</dd>
                </>
              ) : null}
            </dl>
            {hasPassword ? (
              <div className="flex flex-col gap-4">
                <h3 className="text-[15px] font-semibold">Change password</h3>
                <PasswordForm />
              </div>
            ) : null}
            <SignOutEverywhere />
          </div>
        </Panel>

        <Panel id="company" className="scroll-mt-6">
          <PanelHeader title="Company" />
          {isQualifier ? (
            <div className="px-5 pt-1 pb-5"><CompanyDetailsForm current={details} /></div>
          ) : (
            <p className="px-5 pt-1 pb-5 text-[15px] text-ink">
              {[details?.name, details?.qualifier_name, details?.address_line, [details?.city, details?.state, details?.zip].filter(Boolean).join(" "), details?.phone].filter(Boolean).join(", ") || "Not entered yet"}
            </p>
          )}
        </Panel>

        <Panel id="license" className="scroll-mt-6">
          <PanelHeader title="Contractor license" />
          {license ? (
            <div className="mx-5 rounded-xl bg-ground px-4 py-3">
              <div className="font-semibold">{license.license_type} {license.number}</div>
              <div className="num text-xs text-ink-2">Expires {fmt(license.expires_on)}</div>
            </div>
          ) : !isQualifier ? (
            <p className="px-5 pb-5 text-[15px] text-ink-2">Not entered yet</p>
          ) : null}
          {isQualifier ? <div className={license ? "p-5" : "px-5 pt-1 pb-5"}><LicenseForm current={license} /></div> : null}
        </Panel>

        <Panel id="permission" className="scroll-mt-6">
          <PanelHeader title="Permission to file" />
          <div className="px-5 pt-1 pb-5"><PermissionStatus auth={auth} company={details?.name ?? "This company"} name={details?.qualifier_name ?? undefined} isQualifier={isQualifier} /></div>
        </Panel>

        <Panel id="work" className="scroll-mt-6">
          <PanelHeader title="Your work" />
          <div className="px-5 pt-1 pb-5">
            {isQualifier ? (
              <WorkForm trades={details?.trades ?? []} counties={details?.service_counties ?? []} />
            ) : (
              <p className="text-[15px] text-ink">
                {[...(details?.trades ?? []).map(tradeLabel), ...(details?.service_counties ?? []).map(countyLabel)].join(", ") || "Not set yet"}
              </p>
            )}
          </div>
        </Panel>

        <Panel id="preferences" className="scroll-mt-6">
          <PanelHeader title="Preferences" />
          <div className="px-5 pt-1 pb-5"><VoicePreference /></div>
        </Panel>

        <Panel id="delete" className="scroll-mt-6">
          <PanelHeader title="Delete account" />
          <div className="flex flex-col px-5 pt-1 pb-5"><DeleteAccount companyName={details?.name ?? "the company"} isQualifier={isQualifier} hasPassword={hasPassword} /></div>
        </Panel>
      </div>
    </div>
  );
}
