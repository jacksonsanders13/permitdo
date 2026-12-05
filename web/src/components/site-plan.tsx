import type { PlanModel } from "@/domain/nc/drawing";

const titleCase = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

/**
 * The site plan drawn as SVG, like a plat: street at the bottom, lot lines with their lengths set just
 * outside them, the house, existing buildings, the new shed or fence, setback distances, and a north
 * arrow at the lot's back corner. The view is fitted to the lot, not to the street search area.
 */
export function SitePlan({ model, className, bare = false }: { model: PlanModel; className?: string; bare?: boolean }) {
  const all = [...model.lot, ...(model.house ?? []), ...model.others.flat(), ...(model.shed?.corners ?? []), ...(model.fence?.segments.flatMap((g) => [g.a, g.b]) ?? [])];
  const minX = Math.min(...all.map((p) => p.x));
  const maxX = Math.max(...all.map((p) => p.x));
  const minY = Math.min(...all.map((p) => p.y));
  const maxY = Math.max(...all.map((p) => p.y));
  const span = Math.max(maxX - minX, maxY - minY);
  const fs = Math.max(3.2, span / 30);
  const pad = fs * 4;
  const w = maxX - minX + pad * 2;
  const h = maxY - minY + pad * 2 + fs * 1.6; // room under the front line for the street name
  // drawing y grows downward: the back of the lot at the top, the street at the bottom
  const X = (x: number) => x - minX + pad;
  const Y = (y: number) => maxY - y + pad;
  const pts = (ps: { x: number; y: number }[]) => ps.map((p) => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(" ");
  const cx = X((minX + maxX) / 2);
  const cy = Y((minY + maxY) / 2);
  const front = model.sides.find((s) => s.kind === "front");
  const north = { x: model.north.x, y: -model.north.y };
  // north arrow centred just outside the lot's back right corner, drawn either side of that point
  const ncx = X(maxX) + fs * 2;
  const ncy = Y(maxY) + fs * 2;
  const nx = ncx - north.x * fs * 1.1;
  const ny = ncy - north.y * fs * 1.1;
  return (
    <svg viewBox={`0 0 ${w.toFixed(1)} ${h.toFixed(1)}`} className={className} role="img" aria-label="Site plan">
      {bare ? null : <rect x="0" y="0" width={w} height={h} fill="#ffffff" />}
      <polygon points={pts(model.lot)} fill={bare ? "#fbf9f4" : "#f3f6f2"} stroke="#132033" strokeWidth={0.9} />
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
      {model.sides.map((s, i) => {
        // lengths sit just outside the line they measure, pushed away from the lot's middle
        const mx = (X(s.a.x) + X(s.b.x)) / 2;
        const my = (Y(s.a.y) + Y(s.b.y)) / 2;
        const len = Math.hypot(mx - cx, my - cy) || 1;
        const vertical = Math.abs(X(s.b.x) - X(s.a.x)) < Math.abs(Y(s.b.y) - Y(s.a.y));
        const off = vertical ? fs * 1.6 : fs * 0.9;
        return (
          <text key={i} x={mx + ((mx - cx) / len) * off} y={my + ((my - cy) / len) * off + fs * 0.3} fontSize={fs * 0.85} textAnchor="middle" fill="#132033">
            {s.label}
          </text>
        );
      })}
      {front ? (
        <text x={(X(front.a.x) + X(front.b.x)) / 2} y={(Y(front.a.y) + Y(front.b.y)) / 2 + fs * 2.4} fontSize={fs} textAnchor="middle" fill="#132033" fontWeight={600}>
          {front.street ? titleCase(front.street) : "Street"}
        </text>
      ) : null}
      <g>
        <line x1={nx} y1={ny} x2={nx + north.x * fs * 2.2} y2={ny + north.y * fs * 2.2} stroke="#132033" strokeWidth={0.8} />
        <text x={nx + north.x * fs * 3} y={ny + north.y * fs * 3 + fs / 3} fontSize={fs} textAnchor="middle" fill="#132033">
          N
        </text>
      </g>
    </svg>
  );
}
