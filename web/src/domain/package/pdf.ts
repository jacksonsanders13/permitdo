import "server-only";
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import type { PackageSnapshot } from "./snapshot";

/**
 * Renders a package snapshot as a PDF: cover with job, contractor and approval status; the opening
 * schedule; product approvals; engineer letters; the upload checklist. Rendered from the frozen
 * snapshot every time, so an approved package always prints the same.
 * Standard PDF fonts only cover Latin-1, so text is passed through `safe()` (− becomes -, etc.).
 */
const INK = rgb(0.075, 0.125, 0.2);
const INK2 = rgb(0.29, 0.34, 0.41);
const LINE = rgb(0.79, 0.82, 0.85);
const FAIL = rgb(0.69, 0.18, 0.13);
const PASS = rgb(0.04, 0.43, 0.28);
const ENG = rgb(0.54, 0.34, 0);

const safe = (s: string) =>
  s
    .replace(/[−–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”″]/g, '"')
    .replace(/′/g, "'")
    .replace(/…/g, "...")
    .replace(/[^\x20-\x7e\xa0-\xff]/g, "?");
const date = (iso: string | null) => (iso ? new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" }) : "none");
const money = (cents: number | null) => (cents == null ? "not entered" : `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`);
const insuranceKind: Record<string, string> = { general_liability: "General liability", workers_comp: "Workers' comp", workers_comp_exemption: "Workers' comp exemption" };
const docKind: Record<string, string> = { noa: "Miami-Dade NOA", fl_approval: "FL approval", wind_calc: "Wind calc", opening_list: "Opening list", contract: "Contract", quote: "Quote", engineer_letter: "Engineer's letter", comment_letter: "Comment letter", other: "Other" };

interface Ctx {
  doc: PDFDocument;
  page: PDFPage;
  y: number;
  font: PDFFont;
  bold: PDFFont;
  footer: string;
}
const W = 612; // US Letter
const H = 792;
const M = 48;

function newPage(c: Ctx) {
  c.page = c.doc.addPage([W, H]);
  c.y = H - M;
  c.page.drawText(safe(c.footer), { x: M, y: 24, size: 7.5, font: c.font, color: INK2 });
}
function ensure(c: Ctx, h: number) {
  if (c.y - h < 48) newPage(c);
}
function text(c: Ctx, s: string, opts: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; x?: number; gap?: number } = {}) {
  const size = opts.size ?? 9.5;
  ensure(c, size + 4);
  c.page.drawText(safe(s), { x: opts.x ?? M, y: c.y - size, size, font: opts.bold ? c.bold : c.font, color: opts.color ?? INK });
  c.y -= size + (opts.gap ?? 5);
}
/** Wraps a string to a width; returns the lines. */
function wrap(font: PDFFont, s: string, size: number, width: number): string[] {
  const words = safe(s).split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) > width && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}
function heading(c: Ctx, s: string) {
  ensure(c, 40);
  c.y -= 10;
  text(c, s, { size: 13, bold: true, gap: 6 });
  c.page.drawLine({ start: { x: M, y: c.y }, end: { x: W - M, y: c.y }, thickness: 0.75, color: LINE });
  c.y -= 8;
}
function table(c: Ctx, cols: { label: string; width: number }[], rows: { cells: string[]; color?: ReturnType<typeof rgb>[] }[]) {
  const size = 8.5;
  const drawHeader = () => {
    ensure(c, 30);
    let x = M;
    for (const col of cols) {
      c.page.drawText(safe(col.label), { x, y: c.y - size, size, font: c.bold, color: INK2 });
      x += col.width;
    }
    c.y -= size + 6;
    c.page.drawLine({ start: { x: M, y: c.y }, end: { x: W - M, y: c.y }, thickness: 0.5, color: LINE });
    c.y -= 4;
  };
  drawHeader();
  for (const r of rows) {
    const wrapped = r.cells.map((cell, i) => wrap(c.font, cell, size, cols[i].width - 6));
    const h = Math.max(...wrapped.map((w) => w.length)) * (size + 3) + 5;
    if (c.y - h < 48) {
      newPage(c);
      drawHeader();
    }
    let x = M;
    wrapped.forEach((lines, i) => {
      lines.forEach((ln, k) => c.page.drawText(ln, { x, y: c.y - size - k * (size + 3), size, font: c.font, color: r.color?.[i] ?? INK }));
      x += cols[i].width;
    });
    c.y -= h;
    c.page.drawLine({ start: { x: M, y: c.y + 2 }, end: { x: W - M, y: c.y + 2 }, thickness: 0.25, color: LINE });
  }
}

export async function renderPackagePdf(s: PackageSnapshot, meta: { versionNo: number; status: "draft" | "approved" | "voided"; approvedAt: string | null; approvedByName: string | null; contentSha256: string }): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Permit package v${meta.versionNo}, ${s.job.address}`);
  doc.setAuthor(s.contractor.company);
  doc.setProducer("PermitDo");
  doc.setCreator("PermitDo");
  const c: Ctx = {
    doc,
    page: undefined as unknown as PDFPage,
    y: 0,
    font: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    footer: `${s.job.address}, ${s.job.city} ${s.job.zip}  |  Package v${meta.versionNo}  |  SHA-256 ${meta.contentSha256.slice(0, 16)}...  |  Prepared with PermitDo. ${s.contractor.company} is the applicant.`,
  };
  newPage(c);

  // ---------------------------------------------------------------- cover
  text(c, "Window and door replacement permit package", { size: 18, bold: true, gap: 8 });
  text(c, `${s.job.address}, ${s.job.city} FL ${s.job.zip}`, { size: 12, gap: 4 });
  text(c, s.job.jurisdiction, { color: INK2, gap: 14 });
  if (meta.status === "approved") {
    text(c, `Approved by the license holder${meta.approvedByName ? ` (${meta.approvedByName})` : ""} on ${date(meta.approvedAt)}`, { bold: true, color: PASS, gap: 4 });
  } else {
    text(c, meta.status === "voided" ? "VOIDED: the job changed after this version was built. Do not file." : "DRAFT: not approved by the license holder. Do not file.", { bold: true, color: FAIL, gap: 4 });
  }
  text(c, `Version ${meta.versionNo}. Checked ${date(s.check.checkedAt)} with rule set ${s.check.ruleSetVersion}.`, { color: INK2, gap: 14 });

  heading(c, "Contractor");
  text(c, s.contractor.company, { bold: true });
  text(c, s.contractor.license ? `License ${s.contractor.license.type} ${s.contractor.license.number}, valid until ${date(s.contractor.license.expiresOn)}` : "License: not on file");
  for (const i of s.contractor.insurance) text(c, `${insuranceKind[i.kind] ?? i.kind} insurance valid until ${date(i.expiresOn)}`);
  heading(c, "Job");
  text(c, `Folio: ${s.job.folio ?? "not entered"}`);
  text(c, `Contract value: ${money(s.job.contractValueCents)}`);
  text(c, `${s.openings.length} openings, ${s.approvals.length} product approval${s.approvals.length === 1 ? "" : "s"}`);

  // ---------------------------------------------------------------- application field sheet (schema 2+)
  if (s.application) {
    const a = s.application;
    newPage(c);
    text(c, "Application field sheet", { size: 15, bold: true, gap: 6 });
    for (const ln of wrap(c.font, `Copy these values onto the ${a.form}${a.portal ? ` in ${a.portal}` : ""}. You fill in, sign and file the application yourself; PermitDo never files it.`, 9.5, W - 2 * M)) text(c, ln, { color: INK2, gap: 3 });
    if (!a.verified) {
      c.y -= 2;
      for (const ln of wrap(c.font, "This department's application has not been confirmed against its current form. Check each field name against the form you file.", 8.5, W - 2 * M)) text(c, ln, { size: 8.5, color: ENG, gap: 3 });
    }
    c.y -= 6;
    table(c, [{ label: "Field", width: 150 }, { label: "Value", width: W - 2 * M - 150 }], a.fields.map((f) => ({ cells: [f.label, f.value], color: [INK2, f.value === "Not entered" || f.value === "Not on file" ? FAIL : INK] })));
    if (a.notes.length) {
      c.y -= 6;
      text(c, "The department also asks", { bold: true, gap: 4 });
      for (const note of a.notes) for (const ln of wrap(c.font, `- ${note}`, 9, W - 2 * M)) text(c, ln, { size: 9, gap: 3 });
    }
    c.y -= 6;
    for (const ln of wrap(c.font, "Before you sign: confirm every product is impact resistant (or protected as the approval requires), and that the areas match your plans.", 8.5, W - 2 * M)) text(c, ln, { size: 8.5, color: INK2, gap: 3 });
    if (a.source) text(c, `Source: ${a.source}`, { size: 7.5, color: INK2, gap: 3 });
  }

  // ---------------------------------------------------------------- opening schedule
  heading(c, "Opening schedule");
  table(
    c,
    [
      { label: "Mark", width: 38 },
      { label: "Type", width: 78 },
      { label: "Size (in)", width: 66 },
      { label: "Required psf", width: 62 },
      { label: "Approval and row", width: 150 },
      { label: "Rated psf", width: 58 },
      { label: "Result", width: 64 },
    ],
    s.openings.map((o) => ({
      cells: [
        o.mark,
        `${o.type}${o.units > 1 ? `, ${o.units} mulled` : ""}`,
        `${o.width} x ${o.height}`,
        `+${o.requiredPos} / -${o.requiredNeg}`,
        o.approval ? `${o.approval}: ${o.row}` : "No row assigned",
        o.ratedPos == null ? "" : `+${o.ratedPos} / -${o.ratedNeg}`,
        o.result === "pass" ? "Pass" : o.result === "fail" ? "Fail" : o.result === "engineer" ? "Engineer letter" : o.result === "warn" ? "Review" : "Not checked",
      ],
      color: [INK, INK, INK, INK, INK, INK, o.result === "pass" ? PASS : o.result === "fail" ? FAIL : ENG],
    })),
  );

  // ---------------------------------------------------------------- approvals
  heading(c, "Product approvals");
  table(
    c,
    [
      { label: "Approval", width: 100 },
      { label: "Manufacturer and product", width: 170 },
      { label: "Expires", width: 80 },
      { label: "HVHZ", width: 50 },
      { label: "Code edition", width: 116 },
    ],
    s.approvals.map((a) => ({
      cells: [
        `${a.source === "fl_pa" ? "FL" : "NOA"} ${a.number}${a.revision ? `-${a.revision}` : ""}`,
        [a.manufacturer, a.product].filter(Boolean).join(", ") || "not entered",
        date(a.expiresOn),
        a.hvhz ? "Yes" : "No",
        a.codeEditionYear ? `${a.codeEditionYear} FBC` : "not entered",
      ],
    })),
  );
  if (s.reviewNotes.length) {
    c.y -= 4;
    for (const note of s.reviewNotes) {
      for (const ln of wrap(c.font, `Review: ${note}`, 8.5, W - 2 * M)) text(c, ln, { size: 8.5, color: ENG, gap: 3 });
    }
  }

  // ---------------------------------------------------------------- engineer letters
  if (s.engineerLetters.length) {
    heading(c, "Engineer's letters");
    table(
      c,
      [
        { label: "Opening", width: 60 },
        { label: "Why", width: 150 },
        { label: "Letter", width: 180 },
        { label: "Acknowledged", width: 126 },
      ],
      s.engineerLetters.map((e) => ({ cells: [e.mark, e.rule === "MULLION_COVERED" ? "Mullion not covered by the approval" : e.rule, e.document ?? "Missing", e.acknowledgedAt ? date(e.acknowledgedAt) : "Not yet"] })),
    );
  }

  // ---------------------------------------------------------------- checklist
  heading(c, "Upload checklist");
  const departmentList = s.checklist.some((x) => x.verified !== undefined);
  for (const item of s.checklist) {
    const line = `${item.done ? "[x]" : "[  ]"}  ${item.item}${item.verified === false ? "  (confirm with the department)" : ""}`;
    wrap(c.font, line, 9.5, W - 2 * M - 16).forEach((ln, k) => text(c, ln, { x: k ? M + 18 : M, gap: 3 }));
    c.y -= 3;
  }
  c.y -= 4;
  const note = departmentList
    ? "Items marked \"confirm with the department\" come from general practice, not from the department's own published list. You file the permit yourself, on the department's portal."
    : "This list is general. Confirm it against your building department's own requirements before you file. You file the permit yourself, on the department's portal.";
  for (const ln of wrap(c.font, note, 8.5, W - 2 * M)) text(c, ln, { size: 8.5, color: INK2, gap: 3 });
  if (s.documents.length) {
    heading(c, "Documents on file for this job");
    table(
      c,
      [
        { label: "Kind", width: 110 },
        { label: "File", width: 230 },
        { label: "Pages", width: 50 },
        { label: "SHA-256 (first 16)", width: 126 },
      ],
      s.documents.map((d) => ({ cells: [docKind[d.kind] ?? d.kind, d.name, d.pages ? String(d.pages) : "", d.sha256.slice(0, 16)] })),
    );
  }

  return doc.save();
}
