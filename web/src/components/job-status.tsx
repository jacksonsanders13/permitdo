import { FlagMark } from "@/components/lot";
import { statusInfo } from "@/domain/service";
import { cn } from "@/lib/cn";

/** Where a job stands: a survey flag and a word. `admin` uses the queue's wording. */
export function JobStatusMark({ status, admin = false, className }: { status: string; admin?: boolean; className?: string }) {
  const s = statusInfo(status);
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[13px] font-semibold whitespace-nowrap", s.flag === "solid" ? "text-brand-deep" : s.flag === "down" ? "text-ink-3" : "text-ink", className)}>
      <FlagMark kind={s.flag} />
      {admin ? s.admin : s.label}
    </span>
  );
}

const day = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });
const dayTime = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
export const fmtDay = (iso: string) => day.format(new Date(iso));
export const fmtDayTime = (iso: string) => dayTime.format(new Date(iso));
/** A plain date (no time), like an inspection day. */
export const fmtDate = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

/** A job's messages, oldest first. `mine` is the side this screen belongs to. */
export function Thread({ messages, mine, them }: { messages: { id: number; author: string; body: string; created_at: string }[]; mine: "contractor" | "permitdo"; them: string }) {
  return (
    <ol className="flex flex-col gap-5">
      {messages.map((m) => (
        <li key={m.id} className={cn("max-w-[85%] rounded-xl px-4 py-3", m.author === mine ? "self-end bg-sod-tint" : "self-start bg-ground")}>
          <p className="text-[13px] text-ink-2">
            {m.author === mine ? "You" : them}, {fmtDayTime(m.created_at)}
          </p>
          <p className="mt-1 text-[15px] break-words whitespace-pre-wrap">{m.body}</p>
        </li>
      ))}
    </ol>
  );
}
