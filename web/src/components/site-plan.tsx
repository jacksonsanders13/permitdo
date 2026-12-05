import type { PlanModel } from "@/domain/nc/drawing";

/**
 * The site plan drawn as SVG for the chat: street at the bottom, lot lines with lengths, the house,
 * existing buildings, the new shed or fence, setback distances and a north arrow.
 */
export function SitePlan({ model, className }: { model: PlanModel; className?: string }) {
  const pad = 18;
  const { minX, maxX, minY, maxY } = model.extent;
  const w = maxX - minX + pad * 2;
  const h = maxY - minY + pad * 2 + 14;
  // drawing y grows downward: the back of the lot at the top, the street at the bottom
  const X = (x: number) => x - minX + pad;
  const Y = (y: number) => maxY - y + pad;
  const pts = (ps: { x: number; y: number }[]) => ps.map((p) => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(" ");
  const fs = Math.max(3.2, Math.min(w, h) / 34);
  const front = model.sides.find((s) => s.kind === "front");
  const north = { x: model.north.x, y: -model.north.y };
  const nx = w - pad * 0.9;
  const ny = pad * 1.1;
  return (
    <svg viewBox={`0 0 ${w.toFixed(1)} ${h.toFixed(1)}`} className={className} role="img" aria-label="Site plan">
      <rect x="0" y="0" width={w} height={h} fill="#ffffff" />
      <polygon points={pts(model.lot)} fill="#f3f6f2" stroke="#132033" strokeWidth={0.9} />
      {model.house ? <polygon points={pts(model.house)} fill="#d7dce3" stroke="#4b5769" strokeWidth={0.5} /> : null}
      {model.others.map((o, i) => (
        <polygon key={i} points={pts(o)} fill="#e6e9ee" stroke="#687385" strokeWidth={0.4} strokeDasharray="1.5 1" />
      ))}
      {model.house ? (
        <text x={X(model.house.reduce((s, p) => s + p.x, 0) / model.house.length)} y={Y(model.house.reduce((s, p) => s + p.y, 0) / model.house.length)} fontSize={fs} textAnchor="middle" fill="#4b5769">
          House
        </text>
      ) : null}
      {model.fence
        ? model.fence.segments.map((g, i) => (
            <line key={i} x1={X(g.a.x)} y1={Y(g.a.y)} x2={X(g.b.x)} y2={Y(g.b.y)} stroke={model.fence!.streetSegments.includes(i) ? "#a86a00" : "#5048e5"} strokeWidth={1.6} strokeDasharray="3 1.5" />
          ))
        : null}
      {model.shed ? <polygon points={pts(model.shed.corners)} fill="#5048e5" fillOpacity={0.22} stroke="#5048e5" strokeWidth={0.9} /> : null}
      {model.dims.map((d, i) => (
        <g key={i}>
          <line x1={X(d.a.x)} y1={Y(d.a.y)} x2={X(d.b.x)} y2={Y(d.b.y)} stroke="#b02f22" strokeWidth={0.4} strokeDasharray="1 0.8" />
          <text x={(X(d.a.x) + X(d.b.x)) / 2 + 1} y={(Y(d.a.y) + Y(d.b.y)) / 2 - 1} fontSize={fs * 0.85} fill="#b02f22">
            {d.label}
          </text>
        </g>
      ))}
      {model.sides.map((s, i) => (
        <text key={i} x={(X(s.a.x) + X(s.b.x)) / 2} y={(Y(s.a.y) + Y(s.b.y)) / 2 + (s.kind === "front" ? fs * 1.2 : -1)} fontSize={fs * 0.85} textAnchor="middle" fill="#132033">
          {s.label}
        </text>
      ))}
      {front ? (
        <text x={(X(front.a.x) + X(front.b.x)) / 2} y={h - 4} fontSize={fs} textAnchor="middle" fill="#132033" fontWeight={600}>
          {front.street ?? "Street"}
        </text>
      ) : null}
      <g>
        <line x1={nx} y1={ny} x2={nx + north.x * 9} y2={ny + north.y * 9} stroke="#132033" strokeWidth={0.8} />
        <text x={nx + north.x * 13} y={ny + north.y * 13 + fs / 3} fontSize={fs} textAnchor="middle" fill="#132033">
          N
        </text>
      </g>
    </svg>
  );
}
