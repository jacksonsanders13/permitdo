import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Home-screen icon for iPhones (they ignore SVG icons). Same mark as icon.svg. */
export default function AppleIcon() {
  const bar = (w: number) => <div style={{ height: 20, width: w, borderRadius: 10, background: "#fff", display: "flex" }} />;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", background: "#132033", display: "flex", flexDirection: "column", justifyContent: "center", gap: 14, padding: "0 40px" }}>
        {bar(100)}
        {bar(100)}
        {bar(48)}
      </div>
    ),
    size,
  );
}
