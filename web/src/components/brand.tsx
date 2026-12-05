/**
 * PermitDo "Queue" mark: a permit checklist with the last item being checked off.
 * Indigo on light surfaces; the lighter indigo + white wordmark on dark ones.
 */
export function BrandMark({ size = 24, color = "var(--brand)" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={(size * 25) / 28} viewBox="0 0 28 25" aria-hidden="true" fill="none">
      <rect x="0" y="0" width="26" height="5.4" rx="2.7" fill={color} />
      <rect x="0" y="8.6" width="26" height="5.4" rx="2.7" fill={color} />
      <rect x="0" y="17.2" width="12.5" height="5.4" rx="2.7" fill={color} />
      <path d="M16.2 19.6l3.3 3.3 6.3-6.6" stroke={color} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** `onPhoto`: all white, for the landing hero's sky, where the light indigo mark would disappear. */
export function Brand({ inverted = false, onPhoto = false }: { inverted?: boolean; onPhoto?: boolean }) {
  if (onPhoto) inverted = true;
  return (
    <span className="inline-flex items-center gap-2.5">
      <BrandMark color={onPhoto ? "#ffffff" : inverted ? "var(--brand-light)" : "var(--brand)"} />
      <span className={`text-[20px] leading-none font-bold ${inverted ? "text-white" : "text-[#0b0b0b]"}`}>PermitDo</span>
    </span>
  );
}
