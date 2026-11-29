import Link from "next/link";
import { Banner, Button, Card, Field, inputCls } from "@/components/ui";
import { requireCompany } from "@/lib/company";
import { describeError } from "@/lib/messages";
import { createJob } from "./actions";

const statusLabel: Record<string, string> = {
  draft: "Draft",
  reading: "Reading documents",
  needs_confirmation: "Needs checks",
  checked: "Checked",
  approved: "Approved",
  filed: "Filed",
  corrections: "Corrections",
  issued: "Issued",
  closed: "Closed",
  cancelled: "Cancelled",
};

export default async function JobsPage({ searchParams }: PageProps<"/">) {
  const { error } = await searchParams;
  const { supabase, companyName } = await requireCompany();
  const [{ data: jobs }, { data: jurisdictions }] = await Promise.all([
    supabase.from("jobs").select("id, address_line, city, status, updated_at, jurisdictions(name)").order("updated_at", { ascending: false })
      .returns<{ id: string; address_line: string; city: string; status: string; updated_at: string; jurisdictions: { name: string } | null }[]>(),
    supabase.from("jurisdictions").select("id, name").eq("active", true).order("name"),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-sm text-mute">{companyName}</p>
        <h1 className="text-3xl font-bold tracking-tight">Jobs</h1>
      </div>
      {describeError(error as string | undefined) ? <Banner tone="error">{describeError(error as string)}</Banner> : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card title="Your jobs">
          {jobs && jobs.length > 0 ? (
            <ul className="divide-y divide-line">
              {jobs.map((j) => (
                <li key={j.id}>
                  <Link href={`/jobs/${j.id}`} className="flex items-center justify-between gap-4 py-3 hover:text-brand">
                    <span className="min-w-0">
                      <span className="block font-semibold">{j.address_line}, {j.city}</span>
                      <span className="block text-sm text-mute">{j.jurisdictions?.name}</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-soft px-3 py-1 text-xs font-semibold">{statusLabel[j.status] ?? j.status}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-mute">No jobs yet. Add your first one on the right.</p>
          )}
        </Card>

        <Card title="New job">
          <form action={createJob} className="flex flex-col gap-4">
            <Field label="Building department">
              <select id="jurisdiction_id" name="jurisdiction_id" required className={inputCls}>
                {(jurisdictions ?? []).map((j) => (
                  <option key={j.id} value={j.id}>{j.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Street address">
              <input id="address_line" name="address_line" required className={inputCls} />
            </Field>
            <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
              <Field label="City"><input id="city" name="city" required className={inputCls} /></Field>
              <Field label="ZIP"><input id="zip" name="zip" required pattern="\d{5}(-\d{4})?" inputMode="numeric" className={inputCls} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Folio (optional)"><input id="folio" name="folio" className={inputCls} /></Field>
              <Field label="Contract value ($)"><input id="contract_value" name="contract_value" type="number" min="0" step="0.01" className={inputCls} /></Field>
            </div>
            <Button type="submit">Create job</Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
