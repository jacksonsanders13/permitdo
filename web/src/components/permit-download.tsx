"use client";

import { useState, useTransition } from "react";
import { unlockRequest } from "@/app/(app)/(chat)/permits/actions";
import { PreviewViewer } from "@/components/preview-viewer";
import { Button } from "@/components/ui/button";

/**
 * A finished permit's download, on its Plans page. Paid (or already used from Contractor Pro): a
 * straight download. Otherwise one button: Contractor Pro uses one of the month's permits, pay as
 * you go goes to a $39 checkout. The watermarked preview is free either way.
 */
export function PermitDownload({ id, paid, priceLabel, version, previewOpen = false }: { id: string; paid: boolean; priceLabel: string; version: string; previewOpen?: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        {paid ? (
          <a href={`/permits/${id}/pdf`} className="press inline-flex h-11 items-center rounded-lg bg-ink px-5 text-[15px] font-semibold text-white hover:bg-brand-deep">Download the permit package</a>
        ) : (
          <>
            <Button
              size="lg"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  setMsg(null);
                  const r = await unlockRequest(id);
                  if (!r.ok) setMsg(r.message);
                  else window.location.href = r.url;
                })
              }
            >
              {pending ? "Opening…" : "Download the permit package"}
            </Button>
            <span className="text-sm text-ink-2">{priceLabel}</span>
          </>
        )}
      </div>
      {msg ? <p role="alert" className="text-sm text-fail-ink">{msg}</p> : null}
      <details open={previewOpen}>
        <summary className="cursor-pointer text-sm font-semibold text-brand-deep">{paid ? "See the pages" : "See the preview"}</summary>
        <div className="mt-3">
          <PreviewViewer src={`/permits/${id}/preview`} version={version} />
        </div>
      </details>
    </div>
  );
}
