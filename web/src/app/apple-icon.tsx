import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Home-screen icon for iPhones (they ignore SVG icons). Same mark as icon.svg: white bars, pink check, on asphalt. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", background: "#1f252c", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <svg width="104" height="93" viewBox="0 0 28 25" fill="none">
          <rect x="0" y="0" width="26" height="5.4" rx="1" fill="#fff" />
          <rect x="0" y="8.6" width="26" height="5.4" rx="1" fill="#fff" />
          <rect x="0" y="17.2" width="12.5" height="5.4" rx="1" fill="#fff" />
          <path d="M16.2 19.6l3.3 3.3 6.3-6.6" stroke="#d6006f" strokeWidth="3.4" strokeLinecap="square" />
        </svg>
      </div>
    ),
    size,
  );
}
