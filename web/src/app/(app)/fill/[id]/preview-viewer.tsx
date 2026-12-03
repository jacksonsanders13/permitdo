"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Draws the watermarked preview with pdf.js onto canvases, so phones show every page (their built-in
 * PDF views often show only the first). The preview is already flattened and stamped on the server;
 * a screenshot of it is a picture of a watermarked page, not a form anyone can file.
 */
export function PreviewViewer({ src, version }: { src: string; version: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    const el = box.current;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        const res = await fetch(src, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const doc = await pdfjs.getDocument({ data: new Uint8Array(await res.arrayBuffer()) }).promise;
        if (cancelled || !el) return;
        el.replaceChildren();
        const width = el.clientWidth || 600;
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n);
          const base = page.getViewport({ scale: 1 });
          const scale = (width / base.width) * Math.min(2, window.devicePixelRatio || 1);
          const vp = page.getViewport({ scale });
          const canvas = document.createElement("canvas");
          canvas.width = vp.width;
          canvas.height = vp.height;
          canvas.style.width = "100%";
          canvas.className = "rounded-lg bg-white";
          canvas.setAttribute("aria-label", `Preview, page ${n} of ${doc.numPages}`);
          canvas.setAttribute("role", "img");
          // Shown only once fully drawn: the PREVIEW stamp is drawn last, so a half-drawn page would lack it.
          await page.render({ canvasContext: canvas.getContext("2d")!, viewport: vp }).promise;
          if (cancelled) return;
          el.appendChild(canvas);
        }
        setState("ready");
      } catch {
        if (!cancelled) setState("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [src, version]);

  return (
    <div>
      {state === "loading" ? <p className="py-8 text-sm text-ink-2">Drawing the preview…</p> : null}
      {state === "error" ? <p className="py-8 text-sm text-fail-ink">Couldn&apos;t draw the preview. Reload the page to try again.</p> : null}
      {/* no long-press save, no drag-out, no text selection */}
      <div ref={box} className="flex select-none flex-col gap-3 [-webkit-touch-callout:none]" onContextMenu={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()} />
    </div>
  );
}
