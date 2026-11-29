import { Banner, Button, Card, Field, inputCls } from "@/components/ui";
import { requireCompany } from "@/lib/company";
import { describeError } from "@/lib/messages";
import { saveInsurance, saveLicense } from "./actions";

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const { welcome, error, saved } = await searchParams;
  const { supabase, role, companyName } = await requireCompany();
  const [{ data: licenses }, { data: insurance }] = await Promise.all([
    supabase.from("licenses").select("id, number, license_type, expires_on, verified_at").order("expires_on", { ascending: false }),
    supabase.from("insurance_certs").select("id, kind, expires_on").order("expires_on", { ascending: false }),
  ]);
  const isQualifier = role === "qualifier";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-sm text-mute">{companyName}</p>
        <h1 className="text-3xl font-bold tracking-tight">License &amp; insurance</h1>
      </div>
      {welcome ? <Banner tone="info">Company created. Add your license and liability insurance so packages can pass their checks.</Banner> : null}
      {saved ? <Banner tone="info">Saved.</Banner> : null}
      {describeError(error as string | undefined) ? <Banner tone="error">{describeError(error as string)}</Banner> : null}
      {!isQualifier ? <Banner tone="info">Only the license holder can change these.</Banner> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Contractor license">
          {licenses?.map((l) => (
            <div key={l.id} className="mb-4 rounded-md bg-soft p-3 text-sm">
              <div className="font-semibold">{l.license_type} {l.number}</div>
              <div className="text-mute">Expires {l.expires_on}</div>
              <div className={l.verified_at ? "text-pass" : "text-mute"}>
                {l.verified_at ? `Verified against DBPR ${String(l.verified_at).slice(0, 10)}` : "Waiting for PermitDo to verify against DBPR"}
              </div>
            </div>
          ))}
          <form action={saveLicense} className="flex flex-col gap-4">
            <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3">
              <Field label="Type">
                <select id="license_type" name="license_type" className={inputCls} disabled={!isQualifier}>
                  <option>CGC</option><option>CBC</option><option>CRC</option><option>Other</option>
                </select>
              </Field>
              <Field label="License number"><input id="license_number" name="number" required className={inputCls} disabled={!isQualifier} /></Field>
            </div>
            <Field label="Expires on"><input id="license_expires" name="expires_on" type="date" required className={inputCls} disabled={!isQualifier} /></Field>
            <Button type="submit" disabled={!isQualifier}>{licenses?.length ? "Update license" : "Add license"}</Button>
            <p className="text-xs text-mute">Editing the license clears its verification until PermitDo re-checks it.</p>
          </form>
        </Card>

        <Card title="Insurance">
          {insurance?.map((i) => (
            <div key={i.id} className="mb-4 rounded-md bg-soft p-3 text-sm">
              <div className="font-semibold">{i.kind.replaceAll("_", " ")}</div>
              <div className="text-mute">Expires {i.expires_on}</div>
            </div>
          ))}
          <form action={saveInsurance} className="flex flex-col gap-4">
            <Field label="Kind">
              <select id="insurance_kind" name="kind" className={inputCls} disabled={!isQualifier}>
                <option value="general_liability">General liability</option>
                <option value="workers_comp">Workers&apos; comp</option>
                <option value="workers_comp_exemption">Workers&apos; comp exemption</option>
              </select>
            </Field>
            <Field label="Expires on"><input id="insurance_expires" name="expires_on" type="date" required className={inputCls} disabled={!isQualifier} /></Field>
            <Button type="submit" disabled={!isQualifier}>Add certificate</Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
