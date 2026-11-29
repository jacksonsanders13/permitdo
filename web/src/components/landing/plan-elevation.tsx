/**
 * Landing hero visual (unslop pass 2): a front elevation drawn like an architect's plan sheet.
 * Black ink lines on white, every opening tagged with PermitDo's plan-sheet tags (signature), and
 * one red revision cloud around the window that fails, with the reason as a callout. No colour
 * fields, no gradients: the only colour is the one red mark that means something.
 */
const INK = "var(--ink)";
const MUTED = "var(--ink-3)";
const RED = "var(--fail)";
const GROUND = 300;

type Opening = { mark: string; door?: boolean; x: number; y: number; w: number; h: number; kind: "hung" | "roller" | "pair"; dim: string };
const openings: Opening[] = [
  { mark: "W1", x: 196, y: 168, w: 72, h: 100, kind: "hung", dim: "37" },
  { mark: "W2", x: 312, y: 168, w: 72, h: 100, kind: "hung", dim: "37 1/2" },
  { mark: "D1", door: true, x: 470, y: 162, w: 132, h: 138, kind: "pair", dim: "72" },
  { mark: "W3", x: 680, y: 178, w: 156, h: 80, kind: "roller", dim: "72" },
];

/** `s` scales tags and lettering, so the phone framing (drawn smaller) still reads at 12px or more. */
function Tag({ cx, cy, mark, door, s }: { cx: number; cy: number; mark: string; door?: boolean; s: number }) {
  const w = 34 * s;
  const h = 22 * s;
  const k = 6 * s;
  return (
    <g>
      {door ? (
        <ellipse cx={cx} cy={cy} rx={w / 2} ry={h / 2} fill="var(--surface)" stroke={INK} strokeWidth="1.25" />
      ) : (
        <path d={`M${cx - w / 2 + k} ${cy - h / 2} H${cx + w / 2 - k} L${cx + w / 2} ${cy} L${cx + w / 2 - k} ${cy + h / 2} H${cx - w / 2 + k} L${cx - w / 2} ${cy} Z`} fill="var(--surface)" stroke={INK} strokeWidth="1.25" strokeLinejoin="round" />
      )}
      <text x={cx} y={cy + 4.5 * s} textAnchor="middle" fontSize={12.5 * s} fontWeight="600" fill={INK}>{mark}</text>
    </g>
  );
}

/** A revision cloud: scalloped arcs around a rectangle, the way plan sheets flag a change. */
function revisionCloud(x: number, y: number, w: number, h: number, r = 11) {
  const pts: [number, number][] = [];
  const along = (x1: number, y1: number, x2: number, y2: number) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const n = Math.max(2, Math.round(len / (r * 1.8)));
    for (let i = 0; i < n; i++) pts.push([x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n]);
  };
  along(x, y, x + w, y);
  along(x + w, y, x + w, y + h);
  along(x + w, y + h, x, y + h);
  along(x, y + h, x, y);
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i <= pts.length; i++) {
    const [px, py] = pts[i % pts.length];
    d += ` A${r} ${r} 0 0 1 ${px} ${py}`;
  }
  return d;
}

/**
 * Desktop shows the whole sheet. Phones get their own framing (W1, W2 with its cloud and callout,
 * and D1), so the red mark and its note are never cropped, with larger lettering.
 * `resolved` is the page's closing bookend: the same house after the fix, the cloud gone.
 */
export function PlanElevation({ resolved = false }: { resolved?: boolean }) {
  return (
    <>
      {/* s 1.1 on desktop keeps tags and figures at 12px or more on screen */}
      <div className="hidden sm:block"><Drawing viewBox="0 0 1100 360" s={1.1} resolved={resolved} /></div>
      <div className="sm:hidden"><Drawing viewBox="170 30 480 330" s={1.35} resolved={resolved} /></div>
    </>
  );
}

function Drawing({ viewBox, s, resolved }: { viewBox: string; s: number; resolved: boolean }) {
  // hip roof: eaves at y 138 from x 120..980, ridge at y 58 from x 330..770
  const eaveL = 120, eaveR = 980, eaveY = 138, ridgeL = 330, ridgeR = 770, ridgeY = 58;
  const course = (t: number) => {
    const y = ridgeY + (eaveY - ridgeY) * t;
    const l = ridgeL + (eaveL - ridgeL) * t;
    const r = ridgeR + (eaveR - ridgeR) * t;
    return `M${l} ${y} H${r}`;
  };
  const w2 = openings[1];
  return (
    <svg
      viewBox={viewBox}
      className="block h-auto w-full"
      role="img"
      aria-label={
        resolved
          ? "The same house after the fix: W1, W2, W3 and D1 all meet their NOA."
          : "Front elevation of a house drawn like a plan sheet. Windows W1, W2, W3 and door D1 are tagged. W2 is circled in red: rated −70 psf, needs −72."
      }
    >
      {/* Closing bookend: each opening's glass fills pass-green in turn once the drawing has inked in
          (DrawOnView drives data-draw; without JS it simply shows filled). Under the ink lines. */}
      {resolved ? (
        <g>
          {openings.map((o, i) => (
            <rect key={o.mark} data-glass="" x={o.x + 5} y={o.y + 5} width={o.w - 10} height={o.h - 10} fill="#22b37e" style={{ transitionDelay: `${1.8 + i * 0.3}s` }} />
          ))}
        </g>
      ) : null}
      <g data-ink="" fill="none" stroke={INK} strokeWidth="1.5" strokeLinejoin="round">
        {/* roof */}
        <path d={`M${eaveL} ${eaveY} L${ridgeL} ${ridgeY} H${ridgeR} L${eaveR} ${eaveY} Z`} />
        <g stroke={MUTED} strokeWidth="1">
          {[0.25, 0.5, 0.75].map((t) => <path key={t} d={course(t)} />)}
        </g>
        {/* fascia and walls */}
        <path d={`M${eaveL} ${eaveY} V${eaveY + 8} H${eaveR} V${eaveY}`} />
        <path d={`M140 ${eaveY + 8} V${GROUND} M960 ${eaveY + 8} V${GROUND}`} />
        {/* openings */}
        {openings.map((o) => (
          <g key={o.mark}>
            <rect x={o.x} y={o.y} width={o.w} height={o.h} />
            <rect x={o.x + 5} y={o.y + 5} width={o.w - 10} height={o.h - 10} stroke={MUTED} strokeWidth="1" />
            {o.kind === "hung" ? <path d={`M${o.x + 5} ${o.y + o.h / 2} H${o.x + o.w - 5}`} /> : null}
            {o.kind !== "hung" ? <path d={`M${o.x + o.w / 2} ${o.y + 5} V${o.y + o.h - (o.door ? 0 : 5)}`} /> : null}
            {o.door ? (
              <path d={`M${o.x + o.w / 2 - 10} ${o.y + 74} v14 M${o.x + o.w / 2 + 10} ${o.y + 74} v14`} strokeWidth="2" strokeLinecap="round" />
            ) : (
              <path d={`M${o.x - 6} ${o.y + o.h + 4} H${o.x + o.w + 6}`} strokeWidth="2.5" strokeLinecap="round" />
            )}
          </g>
        ))}
        {/* ground */}
        <path d={`M20 ${GROUND} H1080`} strokeWidth="2" />
        {/* one palm, in ink */}
        <g strokeLinecap="round">
          <path d={`M1022 ${GROUND} Q1016 210 1030 112`} strokeWidth="2.5" />
          {[[-62, 26], [-50, 46], [-22, 56], [62, 24], [50, 44], [24, 56], [-10, -18], [12, -16]].map(([dx, dy], i) => (
            <path key={i} d={`M1030 112 q ${dx * 0.55} ${dy - 22} ${dx} ${dy}`} strokeWidth="1.75" />
          ))}
        </g>
      </g>

      {/* tags (signature) */}
      <g data-fade="">{openings.map((o) => <Tag key={o.mark} cx={o.x + o.w / 2} cy={o.y - 22} mark={o.mark} door={o.door} s={s} />)}</g>

      {/* dimension strings */}
      <g data-fade="" stroke={MUTED} strokeWidth="1" fontSize={12 * s} fill={MUTED}>
        {openings.map((o) => (
          <g key={o.mark}>
            <path d={`M${o.x} 322 H${o.x + o.w} M${o.x} 316 v12 M${o.x + o.w} 316 v12`} />
            {/* On phones the callout's larger lettering needs the whole line, so dimension figures give way to it. */}
            {resolved || (o.mark !== "W2" && s < 1.2) ? <text x={o.x + o.w / 2} y="346" textAnchor="middle" stroke="none">{o.dim}″</text> : null}
          </g>
        ))}
      </g>

      {/* the revision cloud: the one thing in colour (gone once the job is fixed) */}
      {resolved ? null : (
        <>
          <path d={revisionCloud(w2.x - 22, w2.y - 46, w2.w + 44, w2.h + 64)} fill="none" stroke={RED} strokeWidth="2" strokeLinejoin="round" />
          <path d={`M${w2.x + w2.w / 2} ${w2.y + w2.h + 18} V328`} stroke={RED} strokeWidth="1.25" />
          <text x={w2.x + w2.w / 2} y="350" textAnchor="middle" fontSize={13 * s} fontWeight="600" fill={RED}>Rated −70 psf, needs −72</text>
        </>
      )}
    </svg>
  );
}
