import { ImageResponse } from "next/og";

export const alt = "PermitDo: check every window against its NOA before you file";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The link preview (iMessage, Facebook, LinkedIn, Slack): night navy, the mark, the one-line promise. */
export default function OpengraphImage() {
  const tag = (label: string, color: string, w: number, h: number) => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
      <div style={{ width: w, height: h, border: `6px solid ${color}`, borderRadius: 4, display: "flex", background: "rgba(255,255,255,0.04)" }} />
      <div style={{ fontSize: 22, color, display: "flex" }}>{label}</div>
    </div>
  );
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 72px", background: "#0B1422", color: "#fff", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ width: 56, height: 56, borderRadius: 14, background: "#5048e5", display: "flex", flexDirection: "column", justifyContent: "center", gap: 6, padding: "0 13px" }}>
            <div style={{ height: 7, borderRadius: 4, background: "#fff", display: "flex" }} />
            <div style={{ height: 7, borderRadius: 4, background: "#fff", display: "flex" }} />
            <div style={{ height: 7, width: 16, borderRadius: 4, background: "#fff", display: "flex" }} />
          </div>
          <div style={{ fontSize: 40, fontWeight: 600, display: "flex" }}>PermitDo</div>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 48 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 640 }}>
            <div style={{ fontSize: 60, lineHeight: 1.08, fontWeight: 600, display: "flex" }}>Check every window against its NOA before you file</div>
            <div style={{ fontSize: 28, color: "#A9B4C4", display: "flex" }}>Impact window and door permits in Miami-Dade and Broward</div>
          </div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 28 }}>
            {tag("Pass", "#3FBF8A", 110, 170)}
            {tag("Pass", "#3FBF8A", 90, 130)}
            {tag("Fix", "#F07261", 150, 110)}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
