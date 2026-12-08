import { cn } from "@/lib/cn";

/*
 * The staked-lot vocabulary: lath stakes, survey flags and pink string line. Drawn, not iconified.
 */

/**
 * A survey flag on a short stake, as a status mark; each state is its own shape. `solid` pink flag =
 * ready, `ink` flag with a check = bought, `open` outline flag = still going, `down` flag lowered to
 * the foot of the stake = stopped.
 */
export function FlagMark({ kind, className }: { kind: "open" | "solid" | "ink" | "down"; className?: string }) {
  const fill = kind === "solid" ? "var(--brand)" : kind === "ink" ? "var(--ink)" : "none";
  const stroke = kind === "open" || kind === "down" ? "var(--ink-3)" : fill;
  return (
    <svg width="14" height="16" viewBox="0 0 14 16" aria-hidden="true" className={cn("shrink-0", className)}>
      <rect x="1" y="1" width="2" height="15" fill="var(--stake)" />
      {kind === "down" ? (
        <path d="M3 9.5h9l-2.5 3 2.5 3H3z" fill="none" stroke={stroke} strokeWidth="1.2" strokeLinejoin="round" />
      ) : (
        <path d="M3 1.5h9l-2.5 3 2.5 3H3z" fill={fill} stroke={stroke} strokeWidth="1.2" strokeLinejoin="round" />
      )}
      {kind === "ink" ? <path d="M5.2 4.6l1.4 1.4 2.6-2.6" stroke="#fff" strokeWidth="1.2" fill="none" /> : null}
    </svg>
  );
}

/** Where a permit stands, as a flag and a word: never colour alone. */
export function PermitPhase({ status, paid, className }: { status: string; paid?: boolean; className?: string }) {
  const p =
    status === "ready"
      ? paid
        ? { kind: "ink" as const, label: "Bought", text: "text-ink" }
        : { kind: "solid" as const, label: "Ready", text: "text-brand-deep" }
      : status === "closed"
        ? { kind: "down" as const, label: "Stopped", text: "text-ink-3" }
        : { kind: "open" as const, label: "In progress", text: "text-ink-2" };
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[13px] font-semibold whitespace-nowrap", p.text, className)}>
      <FlagMark kind={p.kind} />
      {p.label}
    </span>
  );
}

/**
 * A rectangle staked out on the lot: a stake with a flag at each corner and pink string line between
 * them. The children sit inside the string. `animate` pulls the string taut once, on first paint.
 */
export function Staked({ children, className, animate = false }: { children: React.ReactNode; className?: string; animate?: boolean }) {
  const corners = [
    ["left-0 top-0", 0],
    ["right-0 top-0", 120],
    ["right-0 bottom-0", 240],
    ["left-0 bottom-0", 360],
  ] as const;
  return (
    <div className={cn("relative p-3", className)}>
      {/* the string, pulled between the stake centres */}
      <svg aria-hidden="true" className="pointer-events-none absolute inset-[6px] h-[calc(100%-12px)] w-[calc(100%-12px)] overflow-visible">
        <rect x="0" y="0" width="100%" height="100%" fill="none" stroke="var(--brand)" strokeWidth="2" pathLength={1} className={animate ? "string-line" : undefined} style={animate ? ({ "--len": 1 } as React.CSSProperties) : undefined} />
      </svg>
      {corners.map(([pos, delay]) => (
        <span key={pos} aria-hidden="true" className={cn("pointer-events-none absolute size-3", pos)}>
          <svg width="12" height="12" viewBox="0 0 12 12" className="absolute inset-0">
            <rect x="1" y="1" width="10" height="10" fill="var(--stake)" stroke="var(--ink)" strokeWidth="1.5" />
          </svg>
          <svg width="22" height="14" viewBox="0 0 22 14" className={cn("absolute bottom-[9px] left-[7px]", animate && "flag")} style={animate ? ({ "--delay": `${delay}ms` } as React.CSSProperties) : undefined}>
            <path d="M0 13 L0 1 L20 4 L14 7 L20 10 L0 13Z" fill="var(--brand)" />
          </svg>
        </span>
      ))}
      <div className="relative">{children}</div>
    </div>
  );
}
