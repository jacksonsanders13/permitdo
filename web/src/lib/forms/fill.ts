import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { degrees, PDFCheckBox, PDFDocument, PDFDropdown, PDFOptionList, PDFRadioGroup, PDFTextField, rgb, StandardFonts } from "pdf-lib";
import type { ApplicationData, FormFill, OfficialForm } from "@/domain/forms/application";

/** Characters Helvetica (WinAnsi) can't draw are replaced, so a name like "Nguyễn" can't crash the fill. */
const winAnsi = (s: string) =>
  s
    .replace(/[−–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .normalize("NFC")
    .replace(/[^\x20-\x7e\xa0-\xff]/g, (ch) => ch.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\x20-\x7e]/g, "?"));

export const loadBlankForm = (form: OfficialForm) => readFile(join(process.cwd(), "forms", form.file));

/**
 * Fills a PDF's form fields from a plan. Normally the fields stay editable, so the contractor can
 * fix anything before signing. `preview` instead flattens the form (no fields left to copy out) and
 * stamps PREVIEW across every page, which is what's shown before the permit is paid for.
 */
export async function fillPdf(blank: Uint8Array, plan: FormFill, opts: { preview?: boolean } = {}): Promise<{ bytes: Uint8Array; skipped: string[] }> {
  const doc = await PDFDocument.load(blank, { ignoreEncryption: true });
  const pdf = doc.getForm();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const skipped: string[] = [];

  for (const [name, value] of Object.entries(plan.text)) {
    const f = pdf.getFieldMaybe(name);
    if (!(f instanceof PDFTextField)) {
      skipped.push(name);
      continue;
    }
    const text = winAnsi(value);
    const max = f.getMaxLength();
    f.setText(max !== undefined ? text.slice(0, max) : text);
    try {
      // Shrink to fit the box (never below 5pt, never above 9pt), so nothing is cut off.
      const r = f.acroField.getWidgets()[0]?.getRectangle();
      if (r && !f.isMultiline()) {
        const at1 = font.widthOfTextAtSize(text, 1);
        f.setFontSize(Math.max(5, Math.min(9, Math.floor(((r.width - 4) / at1) * 2) / 2, r.height - 1)));
      } else if (f.isMultiline()) f.setFontSize(8);
    } catch {
      // Some fields have no default appearance (/DA) to resize; they keep the form's own size.
    }
  }
  for (const [name, value] of Object.entries(plan.select)) {
    const f = pdf.getFieldMaybe(name);
    if (f instanceof PDFRadioGroup && f.getOptions().includes(value)) {
      f.select(value);
      continue;
    }
    if (!(f instanceof PDFOptionList || f instanceof PDFDropdown) || !f.getOptions().includes(value)) {
      skipped.push(name);
      continue;
    }
    // Already showing it (Miami-Dade's state lists default to FL): leave the form's own appearance,
    // since redrawing a one-row list scrolls it back to its first option.
    if (!f.getSelected().includes(value)) f.select(value);
  }
  for (const name of plan.check) {
    const f = pdf.getFieldMaybe(name);
    if (f instanceof PDFCheckBox) f.check();
    else skipped.push(name);
  }
  pdf.updateFieldAppearances(font);
  doc.setProducer("PermitDo");
  doc.setModificationDate(new Date());

  if (opts.preview) {
    pdf.flatten();
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    for (const page of doc.getPages()) {
      const { width, height } = page.getSize();
      const label = "PREVIEW  -  NOT FOR FILING";
      const size = Math.min(width, height) / 11;
      const w = bold.widthOfTextAtSize(label, size);
      const angle = Math.atan2(height, width);
      page.drawText(label, {
        x: width / 2 - (w / 2) * Math.cos(angle) + (size / 3) * Math.sin(angle),
        y: height / 2 - (w / 2) * Math.sin(angle) - (size / 3) * Math.cos(angle),
        size,
        font: bold,
        color: rgb(0.8, 0.16, 0.12),
        opacity: 0.28,
        rotate: degrees((angle * 180) / Math.PI),
      });
      for (const yy of [height * 0.12, height * 0.88]) {
        const small = "PREVIEW";
        page.drawText(small, { x: width / 2 - bold.widthOfTextAtSize(small, 28) / 2, y: yy, size: 28, font: bold, color: rgb(0.8, 0.16, 0.12), opacity: 0.22 });
      }
    }
  }
  return { bytes: await doc.save(), skipped };
}

/** Fills one of the departments' own forms from structured application data. */
export async function fillOfficialForm(form: OfficialForm, data: ApplicationData, opts: { preview?: boolean } = {}) {
  return fillPdf(await loadBlankForm(form), form.fill(data), opts);
}
