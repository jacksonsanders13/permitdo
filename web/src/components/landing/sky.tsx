/**
 * Hero scene: a South Florida dawn. The sky is the backdrop; a low skyline of houses and palms
 * sits only along the bottom edge, at the far left and right, so the headline and the address box
 * sit on open sky (unslop: text on calm space; a scene from the product's world, not blobs).
 * Static, no motion.
 */
const houses = [
  // x, width, wall height, roof height (viewBox 1440 x 150, ground at 150)
  [-10, 130, 34, 24], [130, 96, 28, 20], [236, 120, 38, 26], [1090, 120, 36, 24], [1220, 96, 28, 20], [1324, 130, 38, 26],
] as const;
const palms = [
  // x, height, lean
  [110, 118, -8], [262, 96, 6], [380, 84, -4], [1060, 90, 5], [1196, 120, -7], [1380, 100, 8],
] as const;

function Palm({ x, h, lean }: { x: number; h: number; lean: number }) {
  const ground = 150;
  const top = { x: x + lean, y: ground - h };
  const frond = (dx: number, dy: number) => `M${top.x} ${top.y} q ${dx * 0.55} ${dy - 16} ${dx} ${dy}`;
  return (
    <g stroke="currentColor" strokeLinecap="round" fill="none">
      <path d={`M${x} ${ground} Q ${x + lean * 0.2} ${ground - h * 0.5} ${top.x} ${top.y}`} strokeWidth="3.5" />
      <g strokeWidth="3">
        {[[-40, 16], [-32, 28], [-14, 34], [40, 16], [32, 28], [14, 34], [-6, -12], [8, -10]].map(([dx, dy], i) => (
          <path key={i} d={frond(dx, dy)} />
        ))}
      </g>
    </g>
  );
}

/** The sky behind the whole hero (CSS, so it always fills, at any width). */
export const skyBackground =
  "linear-gradient(180deg, #c3d7ff 0%, #e2e2fb 42%, #ffe1cf 74%, #fff0e4 88%, var(--ground) 100%)";

/** Sun glow and thin dawn clouds, kept high and to the sides. */
export function SkyLight() {
  return (
    <svg viewBox="0 0 1440 700" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <defs>
        <radialGradient id="sun-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff8ef" />
          <stop offset="0.5" stopColor="#ffe8d4" stopOpacity="0.85" />
          <stop offset="1" stopColor="#ffe8d4" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="1210" cy="560" r="230" fill="url(#sun-glow)" />
      <g fill="#ffffff" opacity="0.6">
        <rect x="40" y="120" width="300" height="12" rx="6" />
        <rect x="100" y="140" width="190" height="9" rx="4.5" />
        <rect x="1110" y="96" width="290" height="13" rx="6.5" />
        <rect x="1170" y="118" width="190" height="9" rx="4.5" />
      </g>
    </svg>
  );
}

/** The low skyline along the bottom edge of the hero. */
export function Skyline() {
  return (
    <svg viewBox="0 0 1440 150" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 bottom-0 h-[120px] w-full text-[var(--sky-ink)] sm:h-[150px]" aria-hidden="true">
      <g fill="currentColor">
        {houses.map(([x, w, wall, roof]) => (
          <g key={x}>
            <rect x={x} y={150 - wall} width={w} height={wall} />
            <path d={`M${x - 6} ${150 - wall} L${x + w / 2} ${150 - wall - roof} L${x + w + 6} ${150 - wall} Z`} />
          </g>
        ))}
      </g>
      {palms.map(([x, h, lean]) => <Palm key={x} x={x} h={h} lean={lean} />)}
    </svg>
  );
}
