import { clipSegment, hatchLines, type PlanModel } from "@/domain/nc/drawing";

const titleCase = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

/**
 * The site plan drawn as SVG, like a plat: street at the bottom, lot lines with their lengths set just
 * outside them, the house, existing buildings, the new shed or fence, setback distances, and a north
 * arrow at the lot's back corner. The view is fitted to the lot, not to the street search area.
 *
 * On its own white sheet it is drafted like the PDF (ink property lines, hatched buildings, the street's
 * centerline), with pink kept for the new work so it's quick to find on a phone. `bare` is the brand's
 * sod-field version, for thumbnails and the sign-in page.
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
  // Street centerlines that fall on the sheet, kept below the street's name.
  const centerlines = bare
    ? []
    : (model.streets ?? []).flatMap((s) => s.path.slice(1).map((q, i) => clipSegment(s.path[i], q, { x0: minX - pad, x1: maxX + pad, y0: minY - pad - fs * 1.6, y1: maxY + pad }))).filter((c) => c !== null);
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
      {bare ? (
        <>
          <polygon points={pts(model.lot)} fill="#e9efe4" stroke="#16202c" strokeWidth={0.9} />
          {model.house ? <polygon points={pts(model.house)} fill="#d7dce3" stroke="#475363" strokeWidth={0.5} /> : null}
          {model.others.map((o, i) => (
            <polygon key={i} points={pts(o)} fill="#e6e9ee" stroke="#5d6876" strokeWidth={0.4} strokeDasharray="1.5 1" />
          ))}
        </>
      ) : (
        <>
          {centerlines.map((c, i) => (
            <line key={i} x1={X(c.a.x)} y1={Y(c.a.y)} x2={X(c.b.x)} y2={Y(c.b.y)} stroke="#475363" strokeWidth={fs * 0.07} strokeDasharray={`${fs * 2.4} ${fs * 0.6} ${fs * 0.6} ${fs * 0.6}`} />
          ))}
          {[...model.others, ...(model.house ? [model.house] : [])].map((o, i) => (
            <g key={i}>
              {hatchLines(o, fs * 0.75).map((l, j) => (
                <line key={j} x1={X(l.a.x)} y1={Y(l.a.y)} x2={X(l.b.x)} y2={Y(l.b.y)} stroke="#9aa3ad" strokeWidth={fs * 0.05} />
              ))}
              <polygon points={pts(o)} fill="none" stroke="#16202c" strokeWidth={fs * 0.12} />
            </g>
          ))}
          {model.lot.map((a, i) => {
            // each side starts its own dashes, so every corner is solid
            const b = model.lot[(i + 1) % model.lot.length];
            const long = Math.hypot(b.x - a.x, b.y - a.y) > fs * 6;
            return <line key={i} x1={X(a.x)} y1={Y(a.y)} x2={X(b.x)} y2={Y(b.y)} stroke="#16202c" strokeWidth={fs * 0.24} strokeDasharray={long ? `${fs * 2.8} ${fs * 0.45} ${fs * 0.6} ${fs * 0.45} ${fs * 0.6} ${fs * 0.45}` : undefined} />;
          })}
        </>
      )}
      {model.house ? (
        <text paintOrder="stroke" stroke={bare ? "none" : "#ffffff"} strokeWidth={bare ? 0 : fs * 0.5} x={X(model.house.reduce((s, p) => s + p.x, 0) / model.house.length)} y={Y(model.house.reduce((s, p) => s + p.y, 0) / model.house.length)} fontSize={fs} textAnchor="middle" fill="#475363">
          House
        </text>
      ) : null}
      {model.fence
        ? model.fence.segments.map((g, i) => (
            <line key={i} x1={X(g.a.x)} y1={Y(g.a.y)} x2={X(g.b.x)} y2={Y(g.b.y)} stroke={model.fence!.streetSegments.includes(i) ? "#a86a00" : "#d6006f"} strokeWidth={1.6} strokeDasharray="3 1.5" />
          ))
        : null}
      {model.shed ? <polygon points={pts(model.shed.corners)} fill="#fbd5e8" stroke="#d6006f" strokeWidth={0.9} /> : null}
      {model.dims.map((d, i) => (
        <g key={i}>
          <line x1={X(d.a.x)} y1={Y(d.a.y)} x2={X(d.b.x)} y2={Y(d.b.y)} stroke="#b02f22" strokeWidth={0.4} strokeDasharray="1 0.8" />
          <text x={(X(d.a.x) + X(d.b.x)) / 2 + 1} y={(Y(d.a.y) + Y(d.b.y)) / 2 - 1} fontSize={fs * 0.85} fill="#b02f22" paintOrder="stroke" stroke={bare ? "none" : "#ffffff"} strokeWidth={bare ? 0 : fs * 0.4}>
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
          <text key={i} x={mx + ((mx - cx) / len) * off} y={my + ((my - cy) / len) * off + fs * 0.3} fontSize={fs * 0.85} textAnchor="middle" fill="#16202c">
            {s.label}
          </text>
        );
      })}
      {front ? (
        <text x={(X(front.a.x) + X(front.b.x)) / 2} y={(Y(front.a.y) + Y(front.b.y)) / 2 + fs * 2.4} fontSize={fs} textAnchor="middle" fill="#16202c" fontWeight={600}>
          {front.street ? titleCase(front.street) : "Street"}
        </text>
      ) : null}
      <g>
        <line x1={nx} y1={ny} x2={nx + north.x * fs * 2.2} y2={ny + north.y * fs * 2.2} stroke="#16202c" strokeWidth={0.8} />
        <text x={nx + north.x * fs * 3} y={ny + north.y * fs * 3 + fs / 3} fontSize={fs} textAnchor="middle" fill="#16202c">
          N
        </text>
      </g>
    </svg>
  );
}
