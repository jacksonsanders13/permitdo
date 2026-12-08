import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PermitPhase } from "@/components/lot";
import { cn } from "@/lib/cn";

const when = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
export const statusLabel = (s: string) => (s === "ready" ? "Ready" : s === "closed" ? "Stopped" : "In progress");

/** Today, the past week, and earlier, by Eastern time. */
function group(updatedAt: string, now = new Date()) {
  const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const days = Math.round((Date.parse(day(now)) - Date.parse(day(new Date(updatedAt)))) / 86400000);
  return days <= 0 ? "Today" : days < 7 ? "Previous 7 days" : "Earlier";
}

/**
 * Recent chats beside the conversation (desktop), grouped by day, with a link to all of them. A column
 * against the menu rail, full height; nothing at all until there's a first chat.
 */
export async function PermitList({ supabase, activeId }: { supabase: SupabaseClient; activeId?: string }) {
  const { data } = await supabase.from("permit_requests").select("id, title, status, updated_at").order("updated_at", { ascending: false }).limit(25);
  const rows = data ?? [];
  if (!rows.length) return null;
  const groups = ["Today", "Previous 7 days", "Earlier"].map((g) => [g, rows.filter((r) => group(r.updated_at) === g)] as const).filter(([, list]) => list.length);
  return (
    <nav aria-label="Chat history" className="hidden w-[260px] shrink-0 flex-col overflow-y-auto border-r border-line px-3 py-8 lg:sticky lg:top-0 lg:flex lg:h-screen">
      {groups.map(([label, list]) => (
        <div key={label} className="mb-4 flex flex-col gap-1">
          <h2 className="mb-1 px-3 text-sm text-ink-2">{label}</h2>
          {list.map((r) => (
            <Link key={r.id} href={`/permits/${r.id}`} aria-current={r.id === activeId ? "page" : undefined} className={cn("flex flex-col rounded-lg px-3 py-2 text-sm transition-colors hover:bg-surface", r.id === activeId && "bg-surface")}>
              <span className="truncate font-medium text-ink">{r.title}</span>
              <span className="mt-0.5 flex items-center gap-2 text-xs text-ink-2">
                <PermitPhase status={r.status} className="text-xs" />
                <span className="num">{when(r.updated_at)}</span>
              </span>
            </Link>
          ))}
        </div>
      ))}
      <Link href="/chats" className="px-3 text-sm font-semibold text-ink underline hover:text-ink-2">All chats</Link>
    </nav>
  );
}

/** Phones: the chat list is hidden, so the top of the chat gets History. (Permits in the menu starts a new one.) */
export function ChatsBar() {
  return (
    <div className="mb-4 flex items-center gap-3 lg:hidden">
      <Link href="/chats" className="press flex h-11 items-center gap-2 rounded-lg px-3 text-[15px] font-semibold text-ink hover:bg-surface">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></svg>
        History
      </Link>
    </div>
  );
}
