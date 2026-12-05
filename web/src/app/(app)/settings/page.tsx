import { Notice, Panel, PanelEmpty, PanelHeader } from "@/components/ui/panel";
import { requireCompany } from "@/lib/company";
import { CompanyDetailsForm, LicenseForm, type CompanyDetails } from "./settings-forms";

export const metadata = { title: "Company" };
// Per-user page (session required), so not an instant navigation.
export const instant = false;

const fmt = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export default async function SettingsPage() {
  const { supabase, role, companyId } = await requireCompany();
  const [licenses, company] = await Promise.all([
    supabase.from("licenses").select("id, number, license_type, expires_on").order("expires_on", { ascending: false }),
    supabase.from("companies").select("address_line, city, state, zip, phone, email, qualifier_name").eq("id", companyId).maybeSingle<CompanyDetails>(),
  ]);
  if (licenses.error) throw new Error(licenses.error.message);
  const details = company.data ?? null;
  const detailsSet = !!details?.qualifier_name && !!details.address_line && !!details.phone;
  const isQualifier = role === "qualifier";
  const license = licenses.data[0] ?? null;

  return (
    <div className="flex max-w-[960px] flex-col gap-6">
      <h1 className="display text-[40px]">Company</h1>
      {!isQualifier ? <Notice>Only the license holder can change these</Notice> : null}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="Company details" />
          <p className="px-5 text-sm text-ink-2">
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
          <PanelHeader title="Contractor license" />
          {license ? (
            <div className="border-y border-line px-5 py-4">
              <div className="font-semibold">{license.license_type} {license.number}</div>
              <div className="num text-xs text-ink-2">Expires {fmt(license.expires_on)}</div>
            </div>
          ) : (
            <PanelEmpty>No license number yet. It goes on the application; leave it off if the job doesn&apos;t need one</PanelEmpty>
          )}
          {isQualifier ? <div className="p-5"><LicenseForm current={license} /></div> : null}
        </Panel>
      </div>
    </div>
  );
}
