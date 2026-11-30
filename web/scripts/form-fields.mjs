// Lists the fillable fields of a department's PDF form, to check a new revision before swapping it in.
// Usage (from web/): npm run form-fields -- forms/<file>.pdf
import { readFileSync } from "node:fs";
import { PDFCheckBox, PDFDocument, PDFDropdown, PDFOptionList, PDFRadioGroup, PDFTextField } from "pdf-lib";

const path = process.argv[2];
if (!path) {
  console.error("Usage: npm run form-fields -- <form.pdf>");
  process.exit(1);
}
const doc = await PDFDocument.load(readFileSync(path));
const pages = doc.getPages();
const fields = doc.getForm().getFields();
console.log(`${path}: ${pages.length} pages, ${fields.length} fields`);
for (const f of fields) {
  const kind = f instanceof PDFTextField ? "text" : f instanceof PDFCheckBox ? "check" : f instanceof PDFRadioGroup ? "radio" : f instanceof PDFDropdown ? "dropdown" : f instanceof PDFOptionList ? "list" : "other";
  const w = f.acroField.getWidgets()[0];
  const page = w ? pages.findIndex((p) => p.ref === w.P()) + 1 : 0;
  const r = w?.getRectangle();
  console.log(`${kind.padEnd(8)} p${page} ${r ? `x${Math.round(r.x)} y${Math.round(r.y)} w${Math.round(r.width)}` : ""}  ${JSON.stringify(f.getName())}`);
}
