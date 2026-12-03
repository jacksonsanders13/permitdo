import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { activeQuestions, nextQuestion, progress } from "@/domain/fill/questions";
import { permitPriceLabel } from "@/domain/plans";
import { requireCompany } from "@/lib/company";
import { loadFill, questionsOf } from "@/lib/fill/server";
import { permitPaid } from "@/lib/permits";
import { companyEntitlements, proPermitsThisMonth } from "@/lib/plan";
import { supabaseServer } from "@/lib/supabase/server";
import { FillChat } from "./fill-chat";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/fill/[id]">): Promise<Metadata> {
  const { id } = await params;
  const { data } = await (await supabaseServer()).from("form_fills").select("title").eq("id", id).maybeSingle();
  return { title: data?.title ?? "Fill a permit" };
}

export default async function FillPage({ params, searchParams }: PageProps<"/fill/[id]">) {
  const [{ id }, { paid: paidParam }] = await Promise.all([params, searchParams]);
  const { supabase, companyId } = await requireCompany();
  const fill = await loadFill(supabase, id);
  if (!fill) notFound();
  const qs = questionsOf(fill);
  const next = nextQuestion(qs, fill.answers);
  const [paid, plan, used] = await Promise.all([permitPaid(supabase, { type: "fill", id: fill.id }), companyEntitlements(supabase, companyId), proPermitsThisMonth(supabase, companyId)]);

  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-6">
      <div>
        <Link href="/fill" className="text-sm text-ink-2 hover:text-ink">Fill a permit</Link>
        <h1 className="display mt-1 text-[28px] sm:text-[36px]">{fill.title}</h1>
        {fill.job_id ? <Link href={`/jobs/${fill.job_id}`} className="text-sm text-brand-deep underline underline-offset-2">Back to the job</Link> : null}
      </div>
      <FillChat
        fillId={fill.id}
        current={next ? { id: next.id, prompt: next.prompt, optional: !!next.optional } : null}
        answered={activeQuestions(qs, fill.answers)
          .filter((q) => q.id in fill.answers)
          .map((q) => ({ id: q.id, prompt: q.prompt, value: fill.answers[q.id].value, source: fill.answers[q.id].source }))}
        progress={progress(qs, fill.answers)}
        paid={paid}
        priceLabel={permitPriceLabel(plan, used)}
        previewVersion={fill.updated_at}
        justPaid={paidParam === "1"}
      />
    </div>
  );
}
