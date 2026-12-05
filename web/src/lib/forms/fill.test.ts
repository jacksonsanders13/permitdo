import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { PDFCheckBox, PDFDocument, PDFRadioGroup, PDFTextField } from "pdf-lib";

vi.mock("server-only", () => ({}));

const blank = () => new Uint8Array(readFileSync(join(process.cwd(), "forms", "raleigh-residential-permit-application-rev-2025-08-20.pdf")));

describe("fillPdf on Raleigh's Residential Permit Application", () => {
  it("fills text, ticks boxes, picks radio answers, and keeps the form editable", async () => {
    const { fillPdf } = await import("./fill");
    const { bytes, skipped } = await fillPdf(blank(), {
      text: { "Property Owner": "María Nguyễn", "Project Address": "1518 Fayetteville St, Raleigh, NC 27603", "Provide a detailed project description": "Install a new 10' x 12' storage shed" },
      select: { "Will impervious surface change": "Yes" },
      check: ["Accessory Structure less than 12 ft in any dimension"],
      byHand: [],
    });
    expect(skipped).toEqual([]);
    const f = (await PDFDocument.load(bytes)).getForm();
    // letters Helvetica can't draw are made safe instead of crashing the fill
    expect((f.getField("Property Owner") as PDFTextField).getText()).toBe("María Nguyen");
    expect((f.getField("Accessory Structure less than 12 ft in any dimension") as PDFCheckBox).isChecked()).toBe(true);
    expect((f.getField("Will impervious surface change") as PDFRadioGroup).getSelected()).toBe("Yes");
  });

  it("reports fields that aren't on the form instead of failing silently", async () => {
    const { fillPdf } = await import("./fill");
    const { skipped } = await fillPdf(blank(), { text: { "No Such Field": "x" }, select: {}, check: ["Nope"], byHand: [] });
    expect(skipped).toEqual(["No Such Field", "Nope"]);
  });
});
