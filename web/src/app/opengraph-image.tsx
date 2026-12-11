import { ImageResponse } from "next/og";

export const alt = "PermitDo: tell it the job, get the permit";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * The link preview (iMessage, Facebook, LinkedIn, Slack): the staked lot. The promise on the left,
 * a lot on sod with a pink staked-out rectangle in the back, the street along the bottom.
 */
export default function OpengraphImage() {
  const stake = (x: number, y: number) => (
    <div style={{ position: "absolute", left: x - 7, top: y - 7, width: 14, height: 14, background: "#c9a46c", border: "2px solid #16202c", display: "flex" }} />
  );
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#f3f5f2", color: "#16202c", fontFamily: "sans-serif" }}>
        <div style={{ flex: 1, display: "flex", padding: "56px 64px 0", gap: 56 }}>
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", paddingBottom: 48, width: 560 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <svg width="44" height="40" viewBox="0 0 28 25" fill="none">
                <rect x="0" y="0" width="26" height="5.4" rx="1" fill="#16202c" />
                <rect x="0" y="8.6" width="26" height="5.4" rx="1" fill="#16202c" />
                <rect x="0" y="17.2" width="12.5" height="5.4" rx="1" fill="#16202c" />
                <path d="M16.2 19.6l3.3 3.3 6.3-6.6" stroke="#d6006f" strokeWidth="3.4" strokeLinecap="square" />
              </svg>
              <div style={{ fontSize: 40, fontWeight: 700, display: "flex" }}>PermitDo</div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              <div style={{ fontSize: 68, lineHeight: 1, fontWeight: 700, display: "flex" }}>Tell it the job, get the permit</div>
              <div style={{ fontSize: 28, color: "#475363", display: "flex" }}>Fence and shed permits in Raleigh, Cary, Apex, Holly Springs, Garner, Fuquay-Varina and unincorporated Wake County, NC</div>
            </div>
          </div>
          {/* the lot */}
          <div style={{ flex: 1, display: "flex", position: "relative", background: "#dfe7d8", borderTop: "5px solid #16202c", borderLeft: "5px solid #16202c", borderRight: "5px solid #16202c" }}>
            <div style={{ position: "absolute", left: 60, top: 60, width: 300, height: 150, border: "4px solid #d6006f", background: "#fbd5e8", display: "flex" }} />
            {stake(62, 62)}
            {stake(358, 62)}
            {stake(62, 208)}
            {stake(358, 208)}
            <div style={{ position: "absolute", left: 90, bottom: 0, width: 260, height: 150, background: "#c9cfd6", border: "3px solid #475363", borderBottom: "none", display: "flex" }} />
          </div>
        </div>
        <div style={{ height: 70, background: "#1f252c", borderTop: "5px solid #16202c", display: "flex" }} />
      </div>
    ),
    size,
  );
}
