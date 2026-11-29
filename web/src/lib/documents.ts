/** Document kinds as people name them. Shared by the server and the upload form. */
export const DOC_KINDS = {
  noa: "Miami-Dade NOA",
  fl_approval: "Florida Product Approval",
  wind_calc: "Wind calc",
  opening_list: "Opening list or plans",
  contract: "Signed contract",
  quote: "Quote",
  engineer_letter: "Engineer's letter",
  comment_letter: "City comment letter",
  other: "Other",
} as const;
export type DocKind = keyof typeof DOC_KINDS;
export const isDocKind = (k: string): k is DocKind => k in DOC_KINDS;

/** Matches the storage bucket's limits (migration 0400). */
export const MAX_DOC_BYTES = 25 * 1024 * 1024;
export const DOC_MIME = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/heic": "heic" } as const;
export type DocMime = keyof typeof DOC_MIME;
export const isDocMime = (m: string): m is DocMime => m in DOC_MIME;

/** Storage path: <company>/<job>/<sha256>.<ext>. The hash is re-checked by the server. */
export const docPath = (companyId: string, jobId: string, sha256: string, mime: DocMime) => `${companyId}/${jobId}/${sha256}.${DOC_MIME[mime]}`;

export const fmtBytes = (n: number | null) =>
  n == null ? "" : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / (1024 * 1024)).toFixed(1)} MB`;
