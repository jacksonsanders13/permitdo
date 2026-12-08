import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { degrees, PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import type { PlanModel } from "@/domain/nc/drawing";
import type { Finding } from "@/domain/nc/raleigh";
import { fillPdf } from "@/lib/forms/fill";
import type { RequestRow } from "./engine";

/**
 * The permit package for one request: a site plan drawn to scale on the lot from Wake County GIS, a
 * summary with every rule checked (and its UDO section), how to file in Raleigh, and for sheds the
 * city's own Residential Permit Application filled in. `preview` is the whole package, with the form
 * flattened and "PREVIEW - NOT FOR FILING" across every page.
 */
const INK = rgb(0.075, 0.125, 0.2);
const INK2 = rgb(0.29, 0.34, 0.41);
const LINE = rgb(0.79, 0.82, 0.85);
// survey-flag pink: the new work on the site plan, same as the app's drawing
const BRAND = rgb(0.84, 0, 0.44);
const FAIL = rgb(0.69, 0.18, 0.13);
const PASS = rgb(0.04, 0.43, 0.28);
const WARN = rgb(0.54, 0.34, 0);
// minus and dashes to "-", curly quotes to straight ones, then drop anything the PDF font can't draw
const safe = (s: string) => s.replace(/[\u2212\u2013\u2014]/g, "-").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[^\x20-\x7e\xa0-\xff]/g, "");
const titleCase = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** (919) 961-3903 from whatever was typed; anything that isn't a US number is left as it was. */
export function formatPhone(raw: string | null): string {
  if (!raw) return "";
  const d = raw.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : raw;
}

/** What the application needs from the company's settings and doesn't have yet. */
export function companyGaps(c: PackageInput["company"]): string[] {
  return [
    !c.qualifierName && "license holder's name",
    !c.email && "company email",
    (!c.address || !/\d/.test(c.address)) && "company address",
    !c.phone && "office phone",
    !c.license && "NC contractor license number",
  ].filter((x): x is string => !!x);
}

/**
 * What the contractor adds before filing: the things PermitDo can't know. Said in the chat when a permit
 * finishes, shown next to Download, and printed in the package, so it's never a surprise.
 */
export function fillByHand(type: "fence" | "shed"): string[] {
  return type === "shed"
    ? [
        "Existing and proposed total impervious surface (sq ft), from the survey or a site visit",
        "The property owner's email and phone, if you have them",
        "Your signature and the date on page 2 of the application",
      ]
    : [
        "Type the values from the package into Raleigh's Permit and Development Portal (fences are applied for online)",
        "Attach the property survey with the fence drawn on it, and a picture of the fence style",
      ];
}

export const RALEIGH_FORM_FILE = "raleigh-residential-permit-application-rev-2025-08-20.pdf";

export interface PackageInput {
  row: RequestRow;
  plan: PlanModel;
  findings: Finding[];
  summary: string[];
  company: { name: string; address: string | null; phone: string | null; email: string | null; qualifierName: string | null; license: string | null };
  spec: { type: "fence" | "shed"; width?: number; depth?: number; height: number; style?: string; length?: number; valueCents?: number };
}

function wrap(font: PDFFont, s: string, size: number, width: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const w of safe(s).split(/\s+/)) {
    const next = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) > width && line) {
      out.push(line);
      line = w;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/**
 * Draws the plan in a box (x, y = bottom-left, w, h in points), street at the bottom. Returns where
 * every label went, with the lot lines and the shed's outline, so a test can check nothing collides.
 */
function drawPlan(page: PDFPage, p: PlanModel, box: { x: number; y: number; w: number; h: number }, font: PDFFont, bold: PDFFont) {
  const { minX, maxX, minY, maxY } = p.extent;
  // 22pt at the bottom for the street name, 34pt at the top for the scale bar and north arrow, so
  // neither ever sits on the drawing.
  const k = Math.min(box.w / (maxX - minX), (box.h - 56) / (maxY - minY));
  const ox = box.x + (box.w - (maxX - minX) * k) / 2;
  const oy = box.y + 22;
  const X = (x: number) => ox + (x - minX) * k;
  const Y = (y: number) => oy + (y - minY) * k;
  const poly = (pts: { x: number; y: number }[], opts: { fill?: ReturnType<typeof rgb>; stroke: ReturnType<typeof rgb>; width: number; dash?: number[]; opacity?: number }) => {
    const path = pts.map((q, i) => `${i ? "L" : "M"} ${(X(q.x) - box.x).toFixed(2)} ${(box.y + box.h - Y(q.y)).toFixed(2)}`).join(" ") + " Z";
    page.drawSvgPath(path, { x: box.x, y: box.y + box.h, color: opts.fill, opacity: opts.opacity, borderColor: opts.stroke, borderWidth: opts.width, borderDashArray: opts.dash });
  };
  /** Text on a white backing, so a line running under it never cuts through the words. */
  type Box = { x: number; y: number; w: number; h: number };
  const placed: Box[] = [];
  const labels: { text: string; box: Box }[] = [];
  const boxOf = (s: string, x: number, y: number, size: number, f: PDFFont): Box => ({ x: x - 1.5, y: y - 1.8, w: f.widthOfTextAtSize(safe(s), size) + 3, h: size + 2.6 });
  const overlap = (b: Box, o: Box) => b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h;
  const hits = (b: Box) => placed.some((o) => overlap(b, o));
  // Shapes a label must not cover (the new shed, the dimension lines), on top of the other labels.
  const obstacles: Box[] = [];
  // The new shed's outline (it can sit at an angle, so its real shape, not the box around it).
  let shedPts: { x: number; y: number }[] | null = null;
  const clear = (b: Box, skip?: Box) => !hits(b) && !obstacles.some((o) => o !== skip && overlap(b, o)) && !(shedPts && boxOnPolygon(b, shedPts, 1.5));
  // The lot lines, so the shed's name and the distances don't sit across one.
  type Seg = { a: { x: number; y: number }; b: { x: number; y: number } };
  const lotLines: Seg[] = p.lot.map((q, i) => ({ a: { x: X(q.x), y: Y(q.y) }, b: { x: X(p.lot[(i + 1) % p.lot.length].x), y: Y(p.lot[(i + 1) % p.lot.length].y) } }));
  const crosses = (bx: Box, s: Seg) => {
    // segment against rectangle: an end inside, or the segment crossing one of the four edges
    const inside = (q: { x: number; y: number }) => q.x >= bx.x && q.x <= bx.x + bx.w && q.y >= bx.y && q.y <= bx.y + bx.h;
    if (inside(s.a) || inside(s.b)) return true;
    const cross = (p1: { x: number; y: number }, p2: { x: number; y: number }, p3: { x: number; y: number }, p4: { x: number; y: number }) => {
      const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x);
      if (!d) return false;
      const t = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d;
      const u = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d;
      return t >= 0 && t <= 1 && u >= 0 && u <= 1;
    };
    const c = [{ x: bx.x, y: bx.y }, { x: bx.x + bx.w, y: bx.y }, { x: bx.x + bx.w, y: bx.y + bx.h }, { x: bx.x, y: bx.y + bx.h }];
    return c.some((q, i) => cross(s.a, s.b, q, c[(i + 1) % 4]));
  };
  const inDrawing = (b: Box) => b.x >= box.x && b.x + b.w <= box.x + box.w && b.y >= box.y && b.y + b.h <= box.y + box.h;
  /**
   * Draw a label at the first candidate spot (centers) that covers nothing and crosses no lot line.
   * Failing that, `optional` labels are left off; others take the best spot that at least covers no
   * other label.
   */
  const place = (s: string, size: number, f: PDFFont, color: ReturnType<typeof rgb>, centers: { x: number; y: number }[], opts: { skip?: Box; optional?: boolean } = {}) => {
    const w = f.widthOfTextAtSize(safe(s), size);
    const spots = centers.map((c) => ({ x: c.x - w / 2, y: c.y - size * 0.35 }));
    const ok = (q: { x: number; y: number }, lines: boolean) => {
      const b = boxOf(s, q.x, q.y, size, f);
      return inDrawing(b) && clear(b, opts.skip) && (!lines || !lotLines.some((l) => crosses(b, l)));
    };
    const best = spots.find((q) => ok(q, true));
    if (!best && opts.optional) return;
    const pick = best ?? spots.find((q) => ok(q, false)) ?? spots[0];
    tag(s, pick.x, pick.y, size, f, color);
  };
  const bounds = (pts: { x: number; y: number }[], pad: number): Box => {
    const xs = pts.map((q) => q.x);
    const ys = pts.map((q) => q.y);
    return { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + pad * 2, h: Math.max(...ys) - Math.min(...ys) + pad * 2 };
  };
  const tag = (s: string, x: number, y: number, size: number, f: PDFFont, color: ReturnType<typeof rgb>) => {
    const b = boxOf(s, x, y, size, f);
    placed.push(b);
    labels.push({ text: s, box: b });
    page.drawRectangle({ x: b.x, y: b.y, width: b.w, height: b.h, color: rgb(1, 1, 1), opacity: 0.9 });
    page.drawText(safe(s), { x, y, size, font: f, color });
  };
  poly(p.lot, { fill: rgb(0.91, 0.94, 0.89), stroke: INK, width: 1.4 });
  if (p.house) poly(p.house, { fill: rgb(0.84, 0.86, 0.89), stroke: INK2, width: 0.6 });
  for (const o of p.others) poly(o, { fill: rgb(0.9, 0.91, 0.93), stroke: INK2, width: 0.5, dash: [2, 1.5] });
  // Lot middle on the page, used to put labels on the open side of what they name.
  const cx = X((minX + maxX) / 2);
  const cy = Y((minY + maxY) / 2);
  let shedBox: Box | null = null;
  if (p.shed) {
    shedPts = p.shed.corners.map((q) => ({ x: X(q.x), y: Y(q.y) }));
    poly(p.shed.corners, { fill: BRAND, opacity: 0.25, stroke: BRAND, width: 1.2 });
    shedBox = bounds(shedPts, 1.5);
  }
  if (p.fence) {
    p.fence.segments.forEach((g, i) => page.drawLine({ start: { x: X(g.a.x), y: Y(g.a.y) }, end: { x: X(g.b.x), y: Y(g.b.y) }, thickness: 2, color: p.fence!.streetSegments.includes(i) ? WARN : BRAND, dashArray: [5, 2.5] }));
  }
  // Setback distances: each line first, then its number beside it, clear of the shed and other labels.
  const dimLines = p.dims.map((d) => {
    const a = { x: X(d.a.x), y: Y(d.a.y) };
    const b = { x: X(d.b.x), y: Y(d.b.y) };
    page.drawLine({ start: a, end: b, thickness: 0.6, color: FAIL, dashArray: [2, 1.5] });
    const line = bounds([a, b], 1);
    obstacles.push(line);
    return { d, a, b, line };
  });
  for (const { d, a, b, line } of dimLines) {
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
    const n = { x: -u.y, y: u.x };
    const half = bold.widthOfTextAtSize(safe(d.label), 7) / 2;
    // beside the middle (either side), then past either end, then further out
    const off = Math.abs(n.y) > 0.7 ? 7 : half + 4;
    const centers = [
      { x: m.x + n.x * off, y: m.y + n.y * off },
      { x: m.x - n.x * off, y: m.y - n.y * off },
      { x: b.x + u.x * (half + 5), y: b.y + u.y * 6 },
      { x: a.x - u.x * (half + 5), y: a.y - u.y * 6 },
      { x: m.x + n.x * off * 2.2, y: m.y + n.y * off * 2.2 },
      { x: m.x - n.x * off * 2.2, y: m.y - n.y * off * 2.2 },
      { x: b.x + u.x * (half + 5) + n.x * 8, y: b.y + u.y * 6 + n.y * 8 },
      { x: b.x + u.x * (half + 5) - n.x * 8, y: b.y + u.y * 6 - n.y * 8 },
      { x: m.x + n.x * off * 3.5, y: m.y + n.y * off * 3.5 },
      { x: m.x - n.x * off * 3.5, y: m.y - n.y * off * 3.5 },
      // then anywhere in a widening ring around the line's middle
      ...[12, 18, 26, 36].flatMap((r) => Array.from({ length: 12 }, (_, i) => ({ x: m.x + Math.cos((i * Math.PI) / 6) * (r + half), y: m.y + Math.sin((i * Math.PI) / 6) * r }))),
    ];
    place(d.label, 7, bold, FAIL, centers, { skip: line });
  }
  // The shed's name: next to it, toward the middle of the lot first, stepping further out if needed.
  if (p.shed && shedBox) {
    const s = shedBox;
    const half = bold.widthOfTextAtSize(safe(p.shed.label), 7) / 2;
    const above = s.y + s.h + 6;
    const below = s.y - 8;
    const mid = s.x + s.w / 2;
    const midY = s.y + s.h / 2;
    const centers: { x: number; y: number }[] = [];
    for (const step of [0, 10, 20, 32, 46, 62]) {
      const vertical = [
        { x: mid, y: above + step },
        { x: s.x + half, y: above + step },
        { x: s.x + s.w - half, y: above + step },
        { x: mid, y: below - step },
        { x: s.x + half, y: below - step },
        { x: s.x + s.w - half, y: below - step },
      ];
      // toward the lot's middle first
      if (midY > cy) vertical.push(...vertical.splice(0, 3));
      const sideways = [
        { x: s.x + s.w + half + 4 + step, y: midY },
        { x: s.x - half - 4 - step, y: midY },
      ];
      if (mid > cx) sideways.reverse();
      centers.push(...vertical, ...sideways);
    }
    place(p.shed.label, 7, bold, BRAND, centers);
  }
  // The house's name at its middle, nudged if the shed or a label is there.
  if (p.house) {
    const hc = { x: X(p.house.reduce((s, q) => s + q.x, 0) / p.house.length), y: Y(p.house.reduce((s, q) => s + q.y, 0) / p.house.length) };
    // a U- or L-shaped house can have its middle in the notch, so try spots across the house itself
    const outline = p.house.map((q) => ({ x: X(q.x), y: Y(q.y) }));
    const onHouse = (c: { x: number; y: number }) => boxOnPolygon({ x: c.x, y: c.y, w: 0, h: 0 }, outline) && boxOnPolygon({ x: c.x - 0.5, y: c.y - 0.5, w: 1, h: 1 }, outline);
    const spots = [0, 8, -8, 16, -16, 24, -24, 34, -34, 46, -46].flatMap((dy) => [0, 20, -20, 40, -40].map((dx) => ({ x: hc.x + dx, y: hc.y + dy })));
    place("Existing house", 7, font, INK2, [...spots.filter(onHouse), ...spots]);
  }
  // The street's name in the strip under the drawing, below the front lot line.
  const front = p.sides.find((s) => s.kind === "front");
  const street = front?.street?.trim();
  if (front && street) {
    const label = titleCase(street);
    const fx = (X(front.a.x) + X(front.b.x)) / 2;
    place(label, 9, bold, INK, [0, 40, -40, 80, -80, 120, -120].map((dx) => ({ x: fx + dx, y: box.y + 7 })));
  }
  // Side lengths sit just outside the lot line they measure (inside if there's no room outside),
  // sliding along it to stay clear of everything else. A very short side with no room is left
  // unlabeled rather than crowding its neighbors.
  for (const s of p.sides) {
    const a = { x: X(s.a.x), y: Y(s.a.y) };
    const b = { x: X(s.b.x), y: Y(s.b.y) };
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const segLen = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const u = { x: (b.x - a.x) / segLen, y: (b.y - a.y) / segLen };
    let n = { x: -u.y, y: u.x };
    if (n.x * (m.x - cx) + n.y * (m.y - cy) < 0) n = { x: -n.x, y: -n.y }; // point away from the lot's middle
    const half = font.widthOfTextAtSize(safe(s.label), 7) / 2;
    const off = Math.abs(n.y) > 0.7 ? 7 : half + 5;
    const centers: { x: number; y: number }[] = [];
    for (const side of [1, -1]) {
      for (const extra of [0, 7]) {
        for (const f of [0, 0.2, -0.2, 0.35, -0.35]) {
          centers.push({ x: m.x + u.x * segLen * f + n.x * (off + extra) * side, y: m.y + u.y * segLen * f + n.y * (off + extra) * side });
        }
      }
    }
    place(s.label, 7, font, INK, centers, { optional: segLen < 30 });
  }
  // Scale bar (left) and north arrow (right) in the strip above the drawing.
  const top = box.y + box.h - 12;
  const bar = Math.max(10, Math.round(80 / k / 10) * 10);
  page.drawLine({ start: { x: box.x, y: top }, end: { x: box.x + bar * k, y: top }, thickness: 2, color: INK });
  page.drawText(`${bar} ft`, { x: box.x + bar * k + 4, y: top - 3, size: 7, font, color: INK2 });
  const nx = box.x + box.w - 30;
  const ny = top - 4;
  const len = Math.hypot(p.north.x, p.north.y) || 1;
  const ux = p.north.x / len;
  const uy = p.north.y / len;
  page.drawLine({ start: { x: nx - ux * 7, y: ny - uy * 7 }, end: { x: nx + ux * 7, y: ny + uy * 7 }, thickness: 1.2, color: INK });
  page.drawText("N", { x: nx + ux * 12 - 3, y: ny + uy * 12 - 3, size: 9, font: bold, color: INK });
  return { k, labels, lotLines, shed: shedPts, box };
}

/** Whether a box touches a polygon (grown by `pad` points): a corner inside, or an edge crossing. */
export function boxOnPolygon(b: { x: number; y: number; w: number; h: number }, poly: { x: number; y: number }[], pad = 0): boolean {
  const g = { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 };
  const corners = [{ x: g.x, y: g.y }, { x: g.x + g.w, y: g.y }, { x: g.x + g.w, y: g.y + g.h }, { x: g.x, y: g.y + g.h }];
  const inPoly = (q: { x: number; y: number }) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i];
      const c = poly[j];
      if (a.y > q.y !== c.y > q.y && q.x < ((c.x - a.x) * (q.y - a.y)) / (c.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  };
  if (corners.some(inPoly)) return true;
  if (poly.some((q) => q.x >= g.x && q.x <= g.x + g.w && q.y >= g.y && q.y <= g.y + g.h)) return true;
  const cross = (p1: { x: number; y: number }, p2: { x: number; y: number }, p3: { x: number; y: number }, p4: { x: number; y: number }) => {
    const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x);
    if (!d) return false;
    const t = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d;
    const u = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1;
  };
  return poly.some((q, i) => corners.some((c, k) => cross(q, poly[(i + 1) % poly.length], c, corners[(k + 1) % 4])));
}

/** The site plan's layout, for tests: where each label landed, the lot lines and the shed outline. */
export async function sitePlanLayout(plan: PlanModel) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([792, 612]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  return drawPlan(page, plan, PLAN_BOX, font, bold);
}
const PLAN_BOX = { x: 36, y: 40, w: 500, h: 500 };

/** "PREVIEW - NOT FOR FILING" across each page: one large diagonal, plus a smaller repeat over the whole sheet. */
function stamp(doc: PDFDocument, bold: PDFFont) {
  const red = rgb(0.8, 0.16, 0.12);
  const label = "PREVIEW  -  NOT FOR FILING";
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const size = Math.min(width, height) / 11;
    const w = bold.widthOfTextAtSize(label, size);
    const angle = Math.atan2(height, width);
    page.drawText(label, { x: width / 2 - (w / 2) * Math.cos(angle) + (size / 3) * Math.sin(angle), y: height / 2 - (w / 2) * Math.sin(angle) - (size / 3) * Math.cos(angle), size, font: bold, color: red, opacity: 0.28, rotate: degrees((angle * 180) / Math.PI) });
    for (let y = 24; y < height; y += 96) {
      for (let x = ((y / 96) % 2) * 110 - 60; x < width; x += 260) {
        page.drawText("PREVIEW", { x, y, size: 14, font: bold, color: red, opacity: 0.12, rotate: degrees(20) });
      }
    }
  }
}

export async function renderRequestPackage(input: PackageInput, opts: { preview?: boolean } = {}): Promise<Uint8Array> {
  const { row, plan, findings, summary, company, spec } = input;
  const parcel = row.parcel!;
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const what = spec.type === "shed" ? `Shed, ${spec.width}' x ${spec.depth}', ${spec.height}' tall` : `Fence, ${spec.height}' ${spec.style ?? ""} (about ${spec.length}')`;
  const date = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });
  // County records sometimes leave the city blank; every address here is in Raleigh's jurisdiction.
  const city = titleCase(parcel.city || "Raleigh");
  const where = `${titleCase(parcel.address)}, ${city}, NC ${parcel.zip ?? ""}`.trim();
  const phone = formatPhone(company.phone);
  const gaps = companyGaps(company);
  // An address without a street (just "NC" from onboarding) is left blank rather than printed.
  const companyAddress = company.address && /\d/.test(company.address) ? company.address : "";
  doc.setTitle(`Site plan, ${titleCase(parcel.address)}`);
  doc.setProducer("PermitDo");

  // ---------------------------------------------------------------- page 1: site plan (landscape letter)
  const p1 = doc.addPage([792, 612]);
  p1.drawText("Site plan", { x: 36, y: 576, size: 18, font: bold, color: INK });
  p1.drawText(safe(where), { x: 36, y: 556, size: 11, font, color: INK });
  drawPlan(p1, plan, PLAN_BOX, font, bold);
  // title block
  const tb = [
    ["Proposed work", what],
    ["Owner", titleCase(parcel.owner)],
    ["PIN", parcel.pin],
    ["Zoning", parcel.zoning ? `${parcel.zoning.code}` : "Not found"],
    ["Lot area", `${Math.round(parcel.acres * 43560).toLocaleString()} sq ft (${parcel.acres.toFixed(2)} ac)`],
    ["Contractor", company.name],
    ["License", company.license ?? "Not entered"],
    ["Prepared", date],
  ];
  let ty = 520;
  for (const [k, v] of tb) {
    p1.drawText(k, { x: 560, y: ty, size: 8, font, color: INK2 });
    for (const ln of wrap(font, v, 9, 190)) {
      p1.drawText(ln, { x: 560, y: ty - 11, size: 9, font, color: INK });
      ty -= 11;
    }
    ty -= 16;
  }
  p1.drawLine({ start: { x: 556, y: 40 }, end: { x: 556, y: 540 }, thickness: 0.5, color: LINE });
  let ny = 150;
  for (const ln of wrap(font, "Lot lines and buildings are from Wake County and City of Raleigh GIS, not a survey. Raleigh asks for the property survey with the work drawn on it: check this plan against the survey and attach both.", 7.5, 190)) {
    p1.drawText(ln, { x: 560, y: ny, size: 7.5, font, color: INK2 });
    ny -= 10;
  }

  // ---------------------------------------------------------------- page 2: what was checked, how to file
  const p2 = doc.addPage([612, 792]);
  let y = 750;
  const text = (s: string, o: { size?: number; f?: PDFFont; color?: ReturnType<typeof rgb>; x?: number; gap?: number } = {}) => {
    for (const ln of wrap(o.f ?? font, s, o.size ?? 10, 540 - ((o.x ?? 36) - 36))) {
      p2.drawText(ln, { x: o.x ?? 36, y, size: o.size ?? 10, font: o.f ?? font, color: o.color ?? INK });
      y -= (o.size ?? 10) + 4;
    }
    y -= o.gap ?? 2;
  };
  text("Permit summary", { size: 16, f: bold, gap: 6 });
  text(`${what} at ${titleCase(parcel.address)}, ${city}`, { gap: 8 });
  for (const s of summary) text(`- ${s}`, { size: 9.5 });
  y -= 8;
  text("Rules checked (City of Raleigh UDO)", { size: 12, f: bold, gap: 4 });
  for (const f of findings) {
    const tag = f.level === "pass" ? "Meets" : f.level === "fail" ? "Breaks" : "Check";
    text(`${tag}: ${f.message}  (${f.cite})`, { size: 9, color: f.level === "pass" ? PASS : f.level === "fail" ? FAIL : WARN });
  }
  if (parcel.overlays.length) {
    y -= 6;
    text("Overlay districts at this address", { size: 12, f: bold, gap: 4 });
    for (const o of parcel.overlays) text(`${o.name}: ${o.note}`, { size: 9 });
  }
  y -= 8;
  text("How to file in Raleigh", { size: 12, f: bold, gap: 4 });
  const steps =
    spec.type === "fence"
      ? [
          "Apply in Raleigh's Permit and Development Portal (raleighnc.gov, Permits). Fences are portal-only.",
          "Attach: this site plan, the property survey with the fence drawn on it, and a picture of the fence style.",
          "Contractors must be registered in the portal before managing a project.",
        ]
      : [
          "Email or upload the filled Residential Permit Application (attached) with this site plan and the property survey with the shed drawn on it.",
          "Sheds over 12 ft in any direction need a building permit, with construction drawings.",
          "Contractors must be registered in the Permit and Development Portal before managing a project.",
        ];
  steps.forEach((s, i) => text(`${i + 1}. ${s}`, { size: 9.5 }));
  y -= 8;
  text("Values for the application", { size: 12, f: bold, gap: 4 });
  const vals = [
    ["Project address", `${titleCase(parcel.address)}, Raleigh, NC ${parcel.zip ?? ""}`],
    ["Property owner", titleCase(parcel.owner)],
    ["PIN", parcel.pin],
    ["Type of work", spec.type === "fence" ? "Fence (zoning permit)" : "Accessory structure (shed)"],
    ["Project description", projectDescription(input)],
    ["Construction cost", spec.valueCents != null ? `$${(spec.valueCents / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}` : "Not given"],
    ["Contractor", `${company.name}${company.license ? `, NC license ${company.license}` : ""}`],
    ...(parcel.overlays.length ? [["Overlay district", parcel.overlays.map((o) => o.name).join("; ")]] : []),
    ...(spec.type === "shed" && spec.width && spec.depth ? [["New square feet", String(spec.width * spec.depth)]] : []),
  ];
  for (const [k, v] of vals) text(`${k}: ${v}`, { size: 9.5 });
  y -= 6;
  // What PermitDo can't know: the contractor fills these in (and anything missing from Settings).
  // Fences file online, and "How to file" above already says what to do there.
  const byHand = [
    ...(gaps.length ? [`From your company settings (add them in PermitDo Settings and download again to have them filled): ${gaps.join(", ")}`] : []),
    ...(spec.type === "shed" ? fillByHand("shed") : []),
  ];
  if (byHand.length) {
    text("Before you file, fill in by hand", { size: 12, f: bold, gap: 4 });
    for (const s of byHand) text(`- ${s}`, { size: 9.5, color: s.startsWith("From your company") ? FAIL : INK });
    y -= 6;
  }
  text(`Rules as published in ${"the City of Raleigh UDO"}, checked ${date}. PermitDo prepares the paperwork; the contractor reviews, signs and files it, and is responsible for the work.`, { size: 8, color: INK2 });

  // ---------------------------------------------------------------- the city's own application (sheds)
  if (spec.type === "shed") {
    const blank = await readFile(join(process.cwd(), "forms", RALEIGH_FORM_FILE));
    const small = Math.max(spec.width ?? 0, spec.depth ?? 0, spec.height) <= 12;
    const { bytes } = await fillPdf(new Uint8Array(blank), {
      text: Object.fromEntries(
        Object.entries({
          "Project Contact": company.qualifierName ?? company.name,
          "Application Date": new Date().toLocaleDateString("en-US", { timeZone: "America/New_York" }),
          Email: company.email ?? "",
          Phone: phone,
          "Property Owner": titleCase(parcel.owner),
          "Project Address": `${titleCase(parcel.address)}, Raleigh, NC ${parcel.zip ?? ""}`,
          ...(small ? {} : { Other: "Accessory structure (shed)" }),
          "Provide a detailed project description": projectDescription(input),
          "Overlay District": parcel.overlays.map((o) => o.name).join("; "),
          "New Square Feet": spec.width && spec.depth ? String(spec.width * spec.depth) : "",
          "Total Disturbed Area sqft": spec.width && spec.depth ? String(spec.width * spec.depth) : "",
          "Total Construction Cost": spec.valueCents != null ? (spec.valueCents / 100).toFixed(2) : "",
          // The contractor in both columns: Building (the starred, required one) and Site/Zoning.
          Contractor: company.name,
          Email_3: company.email ?? "",
          Address: companyAddress,
          "NC License": company.license ?? "",
          Phone_3: phone,
          Contractor_2: company.name,
          Email_4: company.email ?? "",
          Address_2: companyAddress,
          "NC License_2": company.license ?? "",
          Phone_4: phone,
          // The applicant (page 2); the signature and date stay for them to sign.
          "Applicant Name": company.qualifierName ?? company.name,
          Email_12: company.email ?? "",
          Phone_12: phone,
        }).filter(([, v]) => v),
      ),
      // A shed adds a roof, so impervious surface changes; it isn't a transit development option.
      select: { "Will impervious surface change": "Yes", option: "No_2" },
      // "undefined_3" is the No box for "Need new water service?"
      check: [small ? "Accessory Structure less than 12 ft in any dimension" : "undefined", "undefined_3"],
      byHand: [],
    }, { preview: false });
    const form = await PDFDocument.load(bytes);
    // The preview's form is flattened (printed, not editable), so it can't be filled in and filed.
    if (opts.preview) form.getForm().flatten();
    const pages = await doc.copyPages(form, form.getPageIndices());
    pages.forEach((pg) => doc.addPage(pg));
  }

  if (opts.preview) stamp(doc, bold);
  return doc.save();
}

export function projectDescription(input: PackageInput): string {
  const { spec, row } = input;
  const at = titleCase(row.parcel!.address);
  return spec.type === "shed"
    ? `Install a new ${spec.width}' x ${spec.depth}' detached storage shed, ${spec.height}' tall, at ${at}, per the attached site plan.`
    : `Install about ${spec.length} ft of new ${spec.height}' ${spec.style ?? ""} fence at ${at}, per the attached site plan.`.replace(/\s+/g, " ");
}
