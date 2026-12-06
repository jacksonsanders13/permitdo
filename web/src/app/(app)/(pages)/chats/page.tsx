import Link from "next/link";
import { requireCompany } from "@/lib/company";
import type { ChatMessage } from "@/lib/nc/engine";
import { statusLabel } from "@/app/(app)/(chat)/permits/sidebar";
import { DeleteChat } from "./delete-chat";

export const metadata = { title: "Chats" };
export const instant = false;

const when = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });

/** The last thing said in a chat, for the row under its title. */
function lastLine(messages: ChatMessage[]) {
  const m = messages[messages.length - 1];
  if (!m) return "";
  return (m.role === "user" ? "You: " : "") + m.text;
}

/** Every permit chat, newest first, searchable by title or address. Bought permits can't be deleted. */
export default async function ChatsPage({ searchParams }: PageProps<"/chats">) {
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const { supabase, companyId } = await requireCompany();
  let req = supabase.from("permit_requests").select("id, title, status, address, updated_at, messages").eq("company_id", companyId).order("updated_at", { ascending: false }).limit(100);
  if (query) {
    // Quoted for PostgREST's or() syntax; characters that mean something there become spaces.
    const like = `%${query.replace(/[%_,()"\\]/g, " ")}%`;
    req = req.or(`title.ilike."${like}",address.ilike."${like}"`);
  }
  const [chats, charges] = await Promise.all([
    req,
    supabase.from("permit_charges").select("subject_id").eq("company_id", companyId).eq("subject_type", "request"),
  ]);
  const paid = new Set((charges.data ?? []).map((c) => c.subject_id as string));
  const rows = chats.data ?? [];

  return (
    <div className="flex max-w-[860px] flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="display text-[40px]">Chats</h1>
        <Link href="/permits" className="press inline-flex h-10 items-center rounded-lg bg-ink px-4 text-sm font-semibold text-white hover:bg-brand-deep">New permit</Link>
      </div>

      <form role="search" className="flex gap-2">
        <label htmlFor="chat-search" className="sr-only">Search chats</label>
        <input
          id="chat-search"
          name="q"
          defaultValue={query}
          placeholder="Search by job or address"
          className="h-11 min-w-0 flex-1 rounded-lg border border-line-input bg-surface px-3 text-[15px] text-ink placeholder:text-ink-3"
        />
        <button className="press h-11 rounded-lg border border-line-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-ground">Search</button>
      </form>

      {rows.length ? (
        <ul className="divide-y divide-line rounded-2xl bg-surface">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-5 py-4">
              <Link href={`/permits/${r.id}`} className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <span className="truncate font-semibold text-ink">{r.title}</span>
                  <span className="text-xs text-ink-2">{paid.has(r.id) ? "Bought" : statusLabel(r.status)}, {when(r.updated_at)}</span>
                </div>
                <p className="mt-1 truncate text-sm text-ink-2">{lastLine((r.messages ?? []) as ChatMessage[])}</p>
              </Link>
              {r.status === "ready" ? <Link href={`/plans/${r.id}`} className="shrink-0 text-sm font-semibold text-brand-deep underline-offset-2 hover:underline">Plan</Link> : null}
              {!paid.has(r.id) ? <DeleteChat id={r.id} title={r.title} /> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-2">{query ? `No chats match "${query}"` : "No chats yet. Start a permit and it shows up here"}</p>
      )}
    </div>
  );
}
