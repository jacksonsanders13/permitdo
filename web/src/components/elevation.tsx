import type { Outcome } from "@/domain/rules/types";

export interface ElevationOpening {
  mark: string;
  type: string;
  widthIn: number;
  heightIn: number;
  units: number;
  outcome: Outcome | null; // null = not checked / out of date
}

const stroke: Record<Outcome | "none", string> = {
  pass: "var(--pass)",
  fail: "var(--fail)",
  engineer: "var(--eng)",
  warn: "var(--eng)",
  none: "var(--line-strong)",
};
const glass: Record<Outcome | "none", string> = {
  pass: "var(--pass-bg)",
  fail: "var(--fail-bg)",
  engineer: "var(--eng-bg)",
  warn: "var(--eng-bg)",
  none: "#eef1f5",
};
const word: Record<Outcome, string> = { pass: "Pass", fail: "Fail", engineer: "Engineer", warn: "Review" };

/**
 * The openings drawn to scale (inches) as one wall elevation, each framed in its check result.
 * Pure SVG with a viewBox, so it scales to any width without JavaScript.
 */
export function Elevation({ openings }: { openings: ElevationOpening[] }) {
  if (openings.length === 0) {
    return (
      <div className="flex h-[200px] items-center justify-center rounded-xl border border-dashed border-line-strong bg-surface text-sm text-ink-2">
        Add openings and they&apos;ll be drawn here to scale.
      </div>
    );
  }
  const gap = 18;
  const maxH = Math.max(...openings.map((o) => o.heightIn));
  const totalW = openings.reduce((s, o) => s + o.widthIn, 0) + gap * (openings.length - 1);
  const label = Math.max(9, maxH * 0.11); // text size in inches, scales with the drawing
  const top = label * 1.9;
  const bottom = label * 2.4;
  const padX = 12;
  const vbW = totalW + padX * 2;
  const vbH = top + maxH + bottom;
  const ground = top + maxH;

  // Left edge of each opening, computed up front (no mutation during render).
  const lefts = openings.map((_, i) => padX + openings.slice(0, i).reduce((s, p) => s + p.widthIn + gap, 0));
  const shapes = openings.map((o, i) => {
    const x = lefts[i];
    const key = o.outcome ?? "none";
    const y = ground - o.heightIn;
    const frame = Math.max(1.6, Math.min(o.widthIn, o.heightIn) * 0.045);
    const cx = x + o.widthIn / 2;
    const unitW = o.widthIn / o.units;
    const isDoor = /door/i.test(o.type) || o.mark.startsWith("D");
    const isHung = /hung/i.test(o.type);
    const el = (
      <g key={o.mark}>
        <rect x={x} y={y} width={o.widthIn} height={o.heightIn} fill={glass[key]} stroke={stroke[key]} strokeWidth={frame} rx={0.6} />
        {/* glass highlight */}
        <path d={`M${x + o.widthIn * 0.18} ${y + o.heightIn * 0.62} L${x + o.widthIn * 0.42} ${y + o.heightIn * 0.24}`} stroke="#fff" strokeWidth={frame * 0.9} strokeLinecap="round" opacity={0.85} />
        {/* mullions between units */}
        {Array.from({ length: o.units - 1 }, (_, i) => (
          <line key={i} x1={x + unitW * (i + 1)} x2={x + unitW * (i + 1)} y1={y} y2={y + o.heightIn} stroke={stroke[key]} strokeWidth={frame} />
        ))}
        {/* meeting rail for hung windows, centre stile for door pairs */}
        {isHung ? <line x1={x} x2={x + o.widthIn} y1={y + o.heightIn / 2} y2={y + o.heightIn / 2} stroke={stroke[key]} strokeWidth={frame * 0.6} opacity={0.7} /> : null}
        {isDoor && o.units === 1 ? <line x1={cx} x2={cx} y1={y} y2={y + o.heightIn} stroke={stroke[key]} strokeWidth={frame * 0.6} opacity={0.7} /> : null}
        <text x={cx} y={y - label * 0.55} textAnchor="middle" fontSize={label} fontWeight={600} fill="var(--ink)">{o.mark}</text>
        <text x={cx} y={ground + label * 1.45} textAnchor="middle" fontSize={label * 0.82} fontWeight={600} fill={o.outcome ? stroke[key] : "var(--ink-3)"}>
          {o.outcome ? word[o.outcome] : "—"}
        </text>
      </g>
    );
    return el;
  });

  return (
    // Width fills the panel and height follows the drawing's own proportions (capped), so a phone
    // shows the same picture smaller instead of a short drawing floating in empty space.
    <svg viewBox={`0 0 ${vbW} ${vbH}`} preserveAspectRatio="xMidYMax meet" className="mx-auto block h-auto max-h-[260px] w-full" role="img" aria-label="Openings drawn to scale, coloured by check result">
      <line x1={0} x2={vbW} y1={ground} y2={ground} stroke="var(--line-strong)" strokeWidth={1.2} />
      {shapes}
    </svg>
  );
}
