"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form";
import { DOC_KINDS, docPath, isDocMime, MAX_DOC_BYTES, type DocKind } from "@/lib/documents";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { registerDocument } from "./document-actions";

async function sha256Hex(file: File) {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Upload one or more files to a job. Files go straight from the browser to storage (so big PDFs don't
 * hit the app server's request limit), then the server re-hashes and records each one.
 * `onUploaded` lets a caller (like the engineer-letter form) use the new document right away.
 */
export function DocumentUpload({
  jobId,
  companyId,
  defaultKind = "noa",
  fixedKind,
  onUploaded,
  label = "Upload",
}: {
  jobId: string;
  companyId: string;
  defaultKind?: DocKind;
  fixedKind?: DocKind;
  onUploaded?: (documentId: string) => void | Promise<void>;
  label?: string;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<DocKind>(fixedKind ?? defaultKind);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(files: FileList) {
    setError(null);
    const supabase = supabaseBrowser();
    for (const file of Array.from(files)) {
      // Phones often report HEIC with an empty type; PDFs from some scanners too. Fall back to the extension.
      const mime = file.type || (/\.pdf$/i.test(file.name) ? "application/pdf" : /\.heic$/i.test(file.name) ? "image/heic" : "");
      if (!isDocMime(mime)) {
        setError(`${file.name}: upload a PDF, JPG, PNG or HEIC file.`);
        continue;
      }
      if (file.size > MAX_DOC_BYTES) {
        setError(`${file.name} is over 25 MB. Upload a smaller copy.`);
        continue;
      }
      setBusy(`Uploading ${file.name}…`);
      const sha = await sha256Hex(file);
      const path = docPath(companyId, jobId, sha, mime);
      const { error: upError } = await supabase.storage.from("job-files").upload(path, file, { contentType: mime, upsert: false });
      // Same file uploaded before: it's already in storage, so just record it again (the server dedupes).
      if (upError && !/exists|duplicate/i.test(upError.message)) {
        setError(`${file.name} didn't upload. Check your connection and try again.`);
        continue;
      }
      setBusy(`Checking ${file.name}…`);
      const res = await registerDocument({ jobId, kind, path, fileName: file.name, mime });
      if (!res.ok) {
        setError(`${file.name}: ${res.message}`);
        continue;
      }
      toast.success(res.message);
      if (res.documentId && onUploaded) await onUploaded(res.documentId);
    }
    setBusy(null);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      {fixedKind ? null : (
        <Field label="What is it?">
          <Select value={kind} onChange={(e) => setKind(e.currentTarget.value as DocKind)}>
            {Object.entries(DOC_KINDS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </Select>
        </Field>
      )}
      <input
        ref={input}
        type="file"
        multiple={!onUploaded}
        accept="application/pdf,image/jpeg,image/png,image/heic,.pdf,.heic"
        className="sr-only"
        id={`upload-${jobId}-${fixedKind ?? "any"}`}
        onChange={(e) => e.currentTarget.files?.length && upload(e.currentTarget.files)}
      />
      <Button intent="secondary" disabled={!!busy} onClick={() => input.current?.click()} aria-describedby={error ? `upload-error-${jobId}` : undefined}>
        {busy ?? label}
      </Button>
      <span className="text-xs text-ink-2">PDF, JPG, PNG or HEIC, up to 25 MB</span>
      {error ? <p id={`upload-error-${jobId}`} role="alert" className="text-sm text-fail-ink">{error}</p> : null}
    </div>
  );
}
