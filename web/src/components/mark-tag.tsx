/**
 * Signature detail (unslop direction): an opening's mark drawn the way architectural plans tag it.
 * Windows get a hexagon, doors get a circle. Used wherever a mark names an opening, and nowhere else.
 */
export const isDoorMark = (mark: string, type = "") => mark.startsWith("D") || /door/i.test(type);

export function MarkTag({ mark, type, className }: { mark: string; type?: string; className?: string }) {
  const door = isDoorMark(mark, type);
  const w = Math.max(30, 10 + mark.length * 8);
  const h = 22;
  const shape = door ? (
    <ellipse cx={w / 2} cy={h / 2} rx={w / 2 - 1} ry={h / 2 - 1} />
  ) : (
    <path d={`M6 1 H${w - 6} L${w - 1} ${h / 2} L${w - 6} ${h - 1} H6 L1 ${h / 2} Z`} strokeLinejoin="round" />
  );
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className={`shrink-0 ${className ?? ""}`} role="img" aria-label={mark}>
      <g fill="var(--surface)" stroke="var(--ink)" strokeWidth="1.25">{shape}</g>
      <text x={w / 2} y={h / 2 + 4} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--ink)" style={{ fontVariantNumeric: "tabular-nums" }}>
        {mark}
      </text>
    </svg>
  );
}
