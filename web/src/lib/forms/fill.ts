import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PDFCheckBox, PDFDocument, PDFDropdown, PDFOptionList, PDFTextField, StandardFonts } from "pdf-lib";
import type { ApplicationData, OfficialForm } from "@/domain/forms/application";

/** Characters Helvetica (WinAnsi) can't draw are replaced, so a name like "Nguyễn" can't crash the fill. */
const winAnsi = (s: string) =>
  s
    .replace(/[−–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .normalize("NFC")
    .replace(/[^\x20-\x7e\xa0-\xff]/g, (ch) => ch.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\x20-\x7e]/g, "?"));

/**
 * Fills the department's blank form. Fields stay editable (not flattened), so the contractor can
 * correct anything in a PDF reader before signing. Returns the PDF and the fields it couldn't set.
 */
export async function fillOfficialForm(form: OfficialForm, data: ApplicationData): Promise<{ bytes: Uint8Array; skipped: string[] }> {
  const blank = await readFile(join(process.cwd(), "forms", form.file));
  const doc = await PDFDocument.load(blank);
  const pdf = doc.getForm();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const plan = form.fill(data);
  const skipped: string[] = [];

  for (const [name, value] of Object.entries(plan.text)) {
    const f = pdf.getFieldMaybe(name);
    if (!(f instanceof PDFTextField)) {
      skipped.push(name);
      continue;
    }
    const text = winAnsi(value);
    f.setText(text);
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
  return { bytes: await doc.save(), skipped };
}
