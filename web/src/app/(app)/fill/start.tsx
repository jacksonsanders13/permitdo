"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { startBuiltinFill, startUploadFill } from "./actions";

async function sha256Hex(file: File) {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Start one of the departments' forms, optionally from a job. */
export function StartBuiltin({ formId, jobId, label, primary }: { formId: string; jobId?: string; label: string; primary?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        intent={primary ? "primary" : "secondary"}
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await startBuiltinFill({ formId, jobId });
            if (r.ok) router.push(`/fill/${r.id}`);
            else setError(r.message);
          })
        }
      >
        {pending ? "Starting…" : label}
      </Button>
      {error ? <p role="alert" className="text-sm text-fail-ink">{error}</p> : null}
    </div>
  );
}

/** Upload any fillable permit PDF: straight to storage, then the server reads it and writes the questions. */
export function StartUpload({ companyId }: { companyId: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") return setError("Upload the form as a PDF.");
    if (file.size > 25 * 1024 * 1024) return setError("That PDF is over 25 MB.");
    setBusy("Uploading…");
    const path = `${companyId}/fills/${await sha256Hex(file)}.pdf`;
    const { error: upError } = await supabaseBrowser().storage.from("job-files").upload(path, file, { contentType: "application/pdf", upsert: false });
    if (upError && !/exists|duplicate/i.test(upError.message)) {
      setBusy(null);
      return setError("The upload didn't go through. Check your connection and try again.");
    }
    setBusy("Reading the form…");
    const r = await startUploadFill({ path, fileName: file.name });
    setBusy(null);
    if (input.current) input.current.value = "";
    if (r.ok) router.push(`/fill/${r.id}`);
    else setError(r.message);
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <input ref={input} type="file" accept="application/pdf,.pdf" className="sr-only" id="fill-upload" onChange={(e) => e.currentTarget.files?.[0] && upload(e.currentTarget.files[0])} />
      <Button intent="secondary" disabled={!!busy} onClick={() => input.current?.click()}>{busy ?? "Upload a permit form"}</Button>
      {error ? <p role="alert" className="text-sm text-fail-ink">{error}</p> : null}
    </div>
  );
}
