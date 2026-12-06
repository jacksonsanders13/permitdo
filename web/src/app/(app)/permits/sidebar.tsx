import Link from "next/link";
import { cn } from "@/lib/cn";
import type { SupabaseClient } from "@supabase/supabase-js";

const when = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });

/** Past permits, newest first. */
export async function PermitList({ supabase, activeId }: { supabase: SupabaseClient; activeId?: string }) {
  const { data } = await supabase.from("permit_requests").select("id, title, status, updated_at").order("updated_at", { ascending: false }).limit(40);
  return (
    <nav aria-label="Your permits" className="flex flex-col gap-1">
      {/* Quiet, like the rows under it: Send is the one primary button on this screen */}
      <Link href="/permits" className="press mb-2 flex h-10 items-center gap-2 rounded-lg px-3 text-[15px] font-semibold text-ink transition-colors hover:bg-surface">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        New permit
      </Link>
      {(data ?? []).map((r) => (
        <Link key={r.id} href={`/permits/${r.id}`} aria-current={r.id === activeId ? "page" : undefined} className={cn("flex flex-col rounded-lg px-3 py-2 text-sm hover:bg-surface", r.id === activeId && "bg-surface")}>
          <span className="truncate font-medium text-ink">{r.title}</span>
          <span className="text-xs text-ink-2">{r.status === "ready" ? "Ready" : r.status === "closed" ? "Stopped" : "In progress"}, {when(r.updated_at)}</span>
        </Link>
      ))}
      {!data?.length ? <p className="px-3 text-sm text-ink-2">Your permits show up here</p> : null}
    </nav>
  );
}
