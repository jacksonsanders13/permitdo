"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { PDFDocument } from "pdf-lib";
import { requireCompany } from "@/lib/company";
import { DOC_MIME, isDocKind, isDocMime, MAX_DOC_BYTES } from "@/lib/documents";
import { describeError, errorCode } from "@/lib/messages";
import { supabaseAdmin } from "@/lib/supabase/admin";

export interface RegisterResult {
  ok: boolean;
  message: string;
  documentId?: string;
}

/**
 * The browser has already put the file in storage at <company>/<job>/<sha256>.<ext>. Here the server
 * reads it back AS THE USER, re-computes the hash itself (the browser's word is never trusted), counts
 * PDF pages, and records the document. A file whose content doesn't match its name is removed.
 */
export async function registerDocument(input: { jobId: string; kind: string; path: string; fileName: string; mime: string }): Promise<RegisterResult> {
  const { supabase, companyId } = await requireCompany();
  const { jobId, kind, path, mime } = input;
  const fileName = input.fileName.trim().slice(0, 255) || "Document";
  if (!isDocKind(kind)) return { ok: false, message: "Pick what kind of document this is." };
  if (!isDocMime(mime)) return { ok: false, message: "Upload a PDF, JPG, PNG or HEIC file." };

  // The job must be visible to this user, and the path must sit in this company's and job's folder.
  const { data: job } = await supabase.from("jobs").select("id").eq("id", jobId).maybeSingle();
  if (!job) return { ok: false, message: describeError("NOT_FOUND")! };
  const m = path.match(/^([0-9a-f-]{36})\/([0-9a-f-]{36})\/([0-9a-f]{64})\.([a-z]+)$/);
  if (!m || m[1] !== companyId || m[2] !== jobId || m[4] !== DOC_MIME[mime]) return { ok: false, message: "That upload didn't go to the right place. Try again." };
  const claimedSha = m[3];

  const { data: blob, error: dlError } = await supabase.storage.from("job-files").download(path);
  if (dlError || !blob) return { ok: false, message: "The upload didn't finish. Try again." };
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes.byteLength > MAX_DOC_BYTES) return { ok: false, message: "Files can be up to 25 MB." };
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (sha !== claimedSha) {
    // Content doesn't match the name it was stored under: remove it (members can't delete; the server can).
    try {
      await supabaseAdmin().storage.from("job-files").remove([path]);
    } catch {
      /* left for cleanup; it is never registered */
    }
    return { ok: false, message: "That file changed while uploading. Try again." };
  }

  let pageCount: number | null = null;
  if (mime === "application/pdf") {
    try {
      pageCount = (await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false })).getPageCount();
    } catch {
      return { ok: false, message: "That PDF couldn't be opened. If it's password protected, save an unlocked copy and upload that." };
    }
  } else {
    pageCount = 1;
  }

  const { data: existing } = await supabase.from("documents").select("id").eq("job_id", jobId).eq("sha256", sha).maybeSingle();
  if (existing) return { ok: true, message: `${fileName} is already on this job`, documentId: existing.id };

  const { data: doc, error } = await supabase
    .from("documents")
    .insert({ company_id: companyId, job_id: jobId, kind, storage_path: path, sha256: sha, page_count: pageCount, file_name: fileName, byte_size: bytes.byteLength })
    .select("id")
    .single();
  if (error) return { ok: false, message: describeError(errorCode(error)) ?? "Couldn't save the document. Try again." };
  revalidatePath(`/jobs/${jobId}`);
  return { ok: true, message: `Uploaded ${fileName}`, documentId: doc.id };
}
