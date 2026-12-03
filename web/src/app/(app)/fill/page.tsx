import Link from "next/link";
import { progress } from "@/domain/fill/questions";
import { OFFICIAL_FORMS } from "@/domain/forms/application";
import { PERMIT_PRICE } from "@/domain/plans";
import { requireCompany } from "@/lib/company";
import { questionsOf, type FillRow } from "@/lib/fill/server";
import { StartBuiltin, StartUpload } from "./start";

export const metadata = { title: "Fill a permit" };
export const instant = false;

const when = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });

export default async function FillHome() {
  const { supabase, companyId } = await requireCompany();
  const [{ data: fills }, { data: charges }] = await Promise.all([
    supabase.from("form_fills").select("*").order("updated_at", { ascending: false }).limit(30).returns<FillRow[]>(),
    supabase.from("permit_charges").select("subject_id").eq("subject_type", "fill"),
  ]);
  const paid = new Set((charges ?? []).map((c) => c.subject_id));

  return (
    <div className="flex max-w-[960px] flex-col gap-6">
      <div>
        <h1 className="display text-[40px]">Fill a permit</h1>
        <p className="mt-2 max-w-xl text-ink-2">Pick the form, then answer a few questions out loud or by typing. PermitDo fills it in, and you pay ${PERMIT_PRICE} only when you download it, or use one of your Contractor Pro permits.</p>
      </div>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {OFFICIAL_FORMS.map((f, i) => (
          <div key={f.id} className="flex flex-col justify-between gap-4 rounded-2xl bg-surface p-5">
            <div>
              <h2 className="text-lg font-semibold">{f.jurisdictions[0] === "miami-dade-unincorporated" ? "Miami-Dade County" : "Broward County"}</h2>
              <p className="mt-1 text-sm text-ink-2">{f.title}</p>
            </div>
            <StartBuiltin formId={f.id} label="Start" primary={i === 0} />
          </div>
        ))}
        <div className="flex flex-col justify-between gap-4 rounded-2xl bg-surface p-5">
          <div>
            <h2 className="text-lg font-semibold">Another department</h2>
            <p className="mt-1 text-sm text-ink-2">Upload the fillable PDF and PermitDo works out what to ask</p>
          </div>
          <StartUpload companyId={companyId} />
        </div>
      </section>

      <section className="rounded-2xl bg-surface">
        <h2 className="px-5 pt-5 text-lg font-semibold">Your forms</h2>
        {fills?.length ? (
          <ul className="divide-y divide-line">
            {fills.map((f) => {
              const pr = progress(questionsOf(f), f.answers);
              const state = paid.has(f.id) ? "Downloaded" : f.status === "ready" ? "Ready to download" : `${pr.done} of ${pr.total} answered`;
              return (
                <li key={f.id}>
                  <Link href={`/fill/${f.id}`} className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-ground">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{f.title}</span>
                      <span className="text-sm text-ink-2">{when(f.updated_at)}</span>
                    </span>
                    <span className={paid.has(f.id) ? "text-sm text-pass-ink" : "text-sm text-ink-2"}>{state}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-5 pt-1 pb-8 text-sm text-ink-2">Nothing yet. Start one above</p>
        )}
      </section>
    </div>
  );
}
