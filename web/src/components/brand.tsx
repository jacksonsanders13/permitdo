/**
 * PermitDo "Queue" mark: a permit checklist with the last item being checked off. The bars are ink
 * (white on asphalt); the check is survey-flag pink.
 */
export function BrandMark({ size = 24, bars = "var(--ink)" }: { size?: number; bars?: string }) {
  return (
    <svg width={size} height={(size * 25) / 28} viewBox="0 0 28 25" aria-hidden="true" fill="none">
      <rect x="0" y="0" width="26" height="5.4" rx="1" fill={bars} />
      <rect x="0" y="8.6" width="26" height="5.4" rx="1" fill={bars} />
      <rect x="0" y="17.2" width="12.5" height="5.4" rx="1" fill={bars} />
      <path d="M16.2 19.6l3.3 3.3 6.3-6.6" stroke="var(--brand)" strokeWidth="3.4" strokeLinecap="square" strokeLinejoin="miter" />
    </svg>
  );
}

/** `inverted`: white wordmark and bars, for asphalt. `onPhoto` is kept as an alias. */
export function Brand({ inverted = false, onPhoto = false }: { inverted?: boolean; onPhoto?: boolean }) {
  const light = inverted || onPhoto;
  return (
    <span className="inline-flex items-center gap-2.5">
      <BrandMark bars={light ? "#ffffff" : "var(--ink)"} />
      <span className={`font-display text-[26px] leading-none font-semibold ${light ? "text-white" : "text-ink"}`}>PermitDo</span>
    </span>
  );
}
