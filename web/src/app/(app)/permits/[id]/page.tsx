import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireCompany } from "@/lib/company";
import { loadRequest } from "@/lib/nc/requests";
import { supabaseServer } from "@/lib/supabase/server";
import { PermitChat } from "../chat";
import { ChatsBar, PermitList } from "../sidebar";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/permits/[id]">): Promise<Metadata> {
  const { id } = await params;
  const { data } = await (await supabaseServer()).from("permit_requests").select("title").eq("id", id).maybeSingle();
  return { title: data?.title ?? "Permit" };
}

export default async function PermitPage({ params }: PageProps<"/permits/[id]">) {
  const { id } = await params;
  const { supabase } = await requireCompany();
  const row = await loadRequest(supabase, id);
  if (!row) notFound();
  return (
    <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="hidden lg:block"><PermitList supabase={supabase} activeId={id} /></aside>
      <div className="min-w-0">
        <ChatsBar />
        <PermitChat requestId={id} messages={row.messages} />
      </div>
    </div>
  );
}
