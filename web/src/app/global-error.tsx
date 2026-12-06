"use client";

/** Last-resort error screen when the root layout itself fails. Inline styles: the app CSS may not have loaded. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#f5f6f8", color: "#132033" }}>
        <main style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, padding: 16, textAlign: "center" }}>
          <h1 style={{ fontSize: 28, margin: 0 }}>PermitDo hit a problem</h1>
          <p style={{ maxWidth: 420, color: "#4b5769", margin: 0 }}>Nothing you saved was lost. Reload the page{error.digest ? ` (code ${error.digest})` : ""}.</p>
          <button onClick={() => reset()} style={{ background: "#132033", color: "#fff", border: 0, borderRadius: 8, padding: "10px 16px", fontWeight: 600, cursor: "pointer" }}>Try again</button>
        </main>
      </body>
    </html>
  );
}
