import Link from "next/link";
import { PendingBadge, VerdictBadge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { requireCompany } from "@/lib/company";
import { todayInFlorida } from "@/lib/dates";
import { InsuranceForm, LicenseForm } from "./settings-forms";

export const metadata = { title: "License & insurance" };
// Per-user page (session required), so not an instant navigation. See jobs/[id]/page.tsx.
export const instant = false;

const fmt = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const kindName: Record<string, string> = { general_liability: "General liability", workers_comp: "Workers' comp", workers_comp_exemption: "Workers' comp exemption" };

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const { welcome } = await searchParams;
  const { supabase, role } = await requireCompany();
  const [licenses, insurance] = await Promise.all([
    supabase.from("licenses").select("id, number, license_type, expires_on, verified_at").order("expires_on", { ascending: false }),
    supabase.from("insurance_certs").select("id, kind, expires_on").order("expires_on", { ascending: false }),
  ]);
  if (licenses.error) throw new Error(licenses.error.message);
  if (insurance.error) throw new Error(insurance.error.message);
  const today = todayInFlorida();
  const isQualifier = role === "qualifier";
  const setUp = licenses.data.length > 0 && insurance.data.some((i) => i.kind === "general_liability");

  return (
    <div className="flex max-w-[960px] flex-col gap-8">
      <div>
        <h1 className="display text-[40px]">License &amp; insurance</h1>
        {welcome && !setUp ? <p className="mt-1 max-w-xl text-ink-2">Your company is set up. Add your license and liability insurance next.</p> : null}
      </div>
      {/* Point to the next step once setup is complete (UTA FRC-014). */}
      {welcome && setUp ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-brand/30 bg-brand-tint px-5 py-4">
          <p className="text-ink">You&apos;re set up. PermitDo will verify your license with the state; you don&apos;t need to wait to start.</p>
          <Link href="/" className={buttonVariants({ intent: "primary" })}>Create your first job</Link>
        </div>
      ) : null}
      {!isQualifier ? <p className="rounded-xl bg-brand-tint px-4 py-3 text-sm text-ink">Only the license holder can change these.</p> : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface">
          <h2 className="display px-5 pt-4 pb-3 text-[22px]">Contractor license</h2>
          {licenses.data.length ? (
            <ul className="divide-y divide-line border-y border-line">
              {licenses.data.map((l) => {
                const expired = l.expires_on < today;
                return (
                  <li key={l.id} className="flex items-start justify-between gap-3 px-5 py-3.5">
                    <div>
                      <div className="font-semibold">{l.license_type} {l.number}</div>
                      <div className="num text-xs text-ink-2">Expires {fmt(l.expires_on)}{l.verified_at ? `, verified with DBPR ${fmt(l.verified_at)}` : ""}</div>
                    </div>
                    {expired ? <VerdictBadge outcome="fail" /> : l.verified_at ? <VerdictBadge outcome="pass" /> : <PendingBadge label="PermitDo verifying" />}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="border-y border-line px-5 py-6 text-sm text-ink-2">No license yet. PermitDo verifies it against the DBPR record before any package can be approved.</p>
          )}
          {isQualifier ? <div className="p-5"><LicenseForm hasLicense={licenses.data.length > 0} /></div> : null}
        </section>

        <section className="rounded-2xl border border-line bg-surface">
          <h2 className="display px-5 pt-4 pb-3 text-[22px]">Insurance</h2>
          {insurance.data.length ? (
            <ul className="divide-y divide-line border-y border-line">
              {insurance.data.map((i) => (
                <li key={i.id} className="flex items-start justify-between gap-3 px-5 py-3.5">
                  <div>
                    <div className="font-semibold">{kindName[i.kind] ?? i.kind}</div>
                    <div className="num text-xs text-ink-2">Expires {fmt(i.expires_on)}</div>
                  </div>
                  <VerdictBadge outcome={i.expires_on < today ? "fail" : "pass"} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-y border-line px-5 py-6 text-sm text-ink-2">No certificates yet. General liability is required.</p>
          )}
          {isQualifier ? <div className="p-5"><InsuranceForm /></div> : null}
        </section>
      </div>
    </div>
  );
}
