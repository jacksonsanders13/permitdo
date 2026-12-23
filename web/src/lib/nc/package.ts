import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { degrees, PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import { clipSegment, hatchLines, type PlanModel } from "@/domain/nc/drawing";
import { nothingToFile, type Finding } from "@/domain/nc/jurisdiction";
import { analyzeLot } from "@/domain/nc/lot";
import { rulesFor } from "@/domain/nc/jurisdictions";
import { RALEIGH } from "@/domain/nc/raleigh";
import { fillPdf } from "@/lib/forms/fill";
import type { RequestRow } from "./engine";

/**
 * The permit package for one request: a site plan drawn to scale on the lot from Wake County GIS, a
 * summary with every rule checked (and its ordinance section), how to file in that town, and, where the
 * town has a fillable form PermitDo knows (Raleigh, for sheds), the town's own application filled in.
 * `preview` is the whole package, with the form flattened and "PREVIEW - NOT FOR FILING" across every page.
 */
const INK = rgb(0.075, 0.125, 0.2);
const INK2 = rgb(0.29, 0.34, 0.41);
// The site plan is black and white, like any drafted sheet: it has to survive a copier and a scanner.
const BLACK = rgb(0, 0, 0);
const HATCH = rgb(0.62, 0.62, 0.62);
const NEW_WORK = rgb(0.8, 0.8, 0.8);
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
export function fillByHand(type: "fence" | "shed", jurisdiction?: string | null): string[] {
  return (rulesFor(jurisdiction) ?? RALEIGH).byHand[type];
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

type P2 = { x: number; y: number };

/** Engineer's scales, feet per inch. The plan is drawn at the largest one that fits the sheet. */
const SCALES = [10, 20, 30, 40, 50, 60, 80, 100, 150, 200, 300, 400, 500, 600, 800, 1000, 1500, 2000];
const TOP_STRIP = 48; // north arrow
const BOTTOM_STRIP = 24; // scale
const SIDE_MARGIN = 26; // lot line lengths
const STREET_FT = 40; // how far in front of the lot the sheet looks for the street's centerline

function drawHatch(page: PDFPage, pts: P2[], gap: number) {
  for (const l of hatchLines(pts, gap)) page.drawLine({ start: l.a, end: l.b, thickness: 0.3, color: HATCH });
}

/** Property line: long dash, two short. Each side starts its own dashes, so every corner is drawn solid. */
function propertyLine(page: PDFPage, a: P2, b: P2) {
  page.drawLine({ start: a, end: b, thickness: 1.6, color: BLACK, dashArray: Math.hypot(b.x - a.x, b.y - a.y) > 40 ? [20, 3, 4, 3, 4, 3] : undefined });
}

/** A fence run: a line with an x every so often. */
function fenceLine(page: PDFPage, a: P2, b: P2) {
  page.drawLine({ start: a, end: b, thickness: 1.1, color: BLACK });
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(1, Math.round(l / 16));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const c = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    for (const s of [1, -1]) page.drawLine({ start: { x: c.x - 2.4, y: c.y - 2.4 * s }, end: { x: c.x + 2.4, y: c.y + 2.4 * s }, thickness: 0.9, color: BLACK });
  }
}

/** Dimension line with a drafting tick at each end. */
function dimLine(page: PDFPage, a: P2, b: P2, thickness: number) {
  page.drawLine({ start: a, end: b, thickness, color: BLACK });
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  // 45 degrees to the line
  const k = { x: (u.x - u.y) * Math.SQRT1_2 * 2.8, y: (u.x + u.y) * Math.SQRT1_2 * 2.8 };
  for (const p of [a, b]) page.drawLine({ start: { x: p.x - k.x, y: p.y - k.y }, end: { x: p.x + k.x, y: p.y + k.y }, thickness: thickness + 0.3, color: BLACK });
}

/**
 * Draws the plan in a box (x, y = bottom-left, w, h in points), street at the bottom, to an engineer's
 * scale. Returns where every label went, with the lot lines and the shed's outline, so a test can check
 * nothing collides.
 */
function drawPlan(page: PDFPage, p: PlanModel, box: { x: number; y: number; w: number; h: number }, font: PDFFont, bold: PDFFont) {
  const { minX, maxX, minY, maxY } = p.extent;
  const roomW = box.w - SIDE_MARGIN * 2;
  const roomH = box.h - TOP_STRIP - BOTTOM_STRIP - 10;
  const front = p.sides.find((s) => s.kind === "front");
  const frontMid = front ? { x: (front.a.x + front.b.x) / 2, y: (front.a.y + front.b.y) / 2 } : { x: (minX + maxX) / 2, y: minY };
  // Feet kept below the lot so the front street's centerline is on the sheet; none when it isn't known.
  const same = (a: string, b: string | null | undefined) => a.trim().toUpperCase() === (b ?? "").trim().toUpperCase();
  const below = (p.streets ?? [])
    .filter((s) => same(s.name, front?.street))
    .flatMap((s) => s.path.slice(1).map((q, i) => clipSegment(s.path[i], q, { x0: frontMid.x - 1, x1: frontMid.x + 1, y0: minY - STREET_FT - 40, y1: minY })))
    .filter((c) => c !== null)
    .map((c) => minY - (c.a.y + c.b.y) / 2);
  const streetFt = below.length ? Math.min(STREET_FT, Math.min(...below) + 6) : 0;
  const fit = Math.max((maxX - minX) / roomW, (maxY - minY + streetFt) / (roomH - (streetFt ? 0 : 16))) * 72;
  const scale = SCALES.find((s) => s >= fit) ?? Math.ceil(fit / 1000) * 1000;
  const k = 72 / scale;
  const tall = (maxY - minY + streetFt) * k + (streetFt ? 0 : 16);
  const ox = box.x + (box.w - (maxX - minX) * k) / 2;
  const oy = box.y + BOTTOM_STRIP + (roomH + 10 - tall) / 2 + tall - (maxY - minY) * k;
  const X = (x: number) => ox + (x - minX) * k;
  const Y = (y: number) => oy + (y - minY) * k;
  const at = (q: P2): P2 => ({ x: X(q.x), y: Y(q.y) });
  const poly = (pts: P2[], opts: { fill?: ReturnType<typeof rgb>; width: number }) => {
    const path = pts.map((q, i) => `${i ? "L" : "M"} ${(X(q.x) - box.x).toFixed(2)} ${(box.y + box.h - Y(q.y)).toFixed(2)}`).join(" ") + " Z";
    page.drawSvgPath(path, { x: box.x, y: box.y + box.h, color: opts.fill, borderColor: BLACK, borderWidth: opts.width });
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
  // Lines a label should keep off when it can: street centerlines and the existing buildings' distances.
  const softLines: Seg[] = [];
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
  const place = (s: string, size: number, f: PDFFont, color: ReturnType<typeof rgb>, centers: { x: number; y: number }[], opts: { skip?: Box; optional?: boolean; own?: Seg } = {}) => {
    const w = f.widthOfTextAtSize(safe(s), size);
    const spots = centers.map((c) => ({ x: c.x - w / 2, y: c.y - size * 0.35 }));
    const ok = (q: { x: number; y: number }, lines: boolean) => {
      const b = boxOf(s, q.x, q.y, size, f);
      return inDrawing(b) && clear(b, opts.skip) && (!lines || !lotLines.some((l) => crosses(b, l)));
    };
    const offSoft = (q: P2) => !softLines.some((l) => l !== opts.own && crosses(boxOf(s, q.x, q.y, size, f), l));
    const best = spots.find((q) => ok(q, true) && offSoft(q)) ?? spots.find((q) => ok(q, true));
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
    page.drawRectangle({ x: b.x, y: b.y, width: b.w, height: b.h, color: rgb(1, 1, 1) });
    page.drawText(safe(s), { x, y, size, font: f, color });
  };
  // Streets: the centerline, long dash and short, run to the edge of the sheet.
  const sheet = { x0: box.x, x1: box.x + box.w, y0: box.y + BOTTOM_STRIP, y1: box.y + box.h - TOP_STRIP };
  for (const st of p.streets ?? []) {
    st.path.slice(1).forEach((q, i) => {
      const c = clipSegment(at(st.path[i]), at(q), sheet);
      if (!c) return;
      page.drawLine({ start: c.a, end: c.b, thickness: 0.5, color: INK2, dashArray: [16, 4, 4, 4] });
      softLines.push(c);
    });
  }
  // Existing buildings: hatched, thin outline.
  for (const o of [...p.others, ...(p.house ? [p.house] : [])]) {
    drawHatch(page, o.map(at), 5);
    poly(o, { width: 0.8 });
  }
  p.lot.forEach((q, i) => propertyLine(page, at(q), at(p.lot[(i + 1) % p.lot.length])));
  // Existing buildings' distances. One too short to hold its ticks and number is left off.
  const existing = (p.existingDims ?? [])
    .map((d) => ({ d, l: { a: at(d.a), b: at(d.b) } }))
    .filter(({ l }) => Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y) >= 6);
  for (const { l } of existing) {
    dimLine(page, l.a, l.b, 0.35);
    softLines.push(l);
  }
  // Lot middle on the page, used to put labels on the open side of what they name.
  const cx = X((minX + maxX) / 2);
  const cy = Y((minY + maxY) / 2);
  let shedBox: Box | null = null;
  if (p.shed) {
    shedPts = p.shed.corners.map(at);
    poly(p.shed.corners, { fill: NEW_WORK, width: 1.8 });
    shedBox = bounds(shedPts, 1.5);
  }
  for (const g of p.fence?.segments ?? []) {
    fenceLine(page, at(g.a), at(g.b));
    softLines.push({ a: at(g.a), b: at(g.b) });
  }
  // Setback distances: each line first, then its number beside it, clear of the shed and other labels.
  const dimLines = p.dims.map((d) => {
    const a = at(d.a);
    const b = at(d.b);
    dimLine(page, a, b, 0.6);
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
    place(d.label, 7, bold, BLACK, centers, { skip: line });
  }
  // The shed's name: next to it, toward the middle of the lot first, stepping further out if needed.
  if (p.shed && shedBox) {
    const s = shedBox;
    const half = bold.widthOfTextAtSize(safe(p.shed.label.toUpperCase()), 7) / 2;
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
    place(p.shed.label.toUpperCase(), 7, bold, BLACK, centers);
  }
  // The house's name at its middle, nudged if the shed or a label is there.
  if (p.house) {
    const hc = { x: X(p.house.reduce((s, q) => s + q.x, 0) / p.house.length), y: Y(p.house.reduce((s, q) => s + q.y, 0) / p.house.length) };
    // a U- or L-shaped house can have its middle in the notch, so try spots across the house itself
    const outline = p.house.map((q) => ({ x: X(q.x), y: Y(q.y) }));
    const onHouse = (c: { x: number; y: number }) => boxOnPolygon({ x: c.x, y: c.y, w: 0, h: 0 }, outline) && boxOnPolygon({ x: c.x - 0.5, y: c.y - 0.5, w: 1, h: 1 }, outline);
    const spots = [0, 8, -8, 16, -16, 24, -24, 34, -34, 46, -46].flatMap((dy) => [0, 20, -20, 40, -40].map((dx) => ({ x: hc.x + dx, y: hc.y + dy })));
    place("EXISTING HOUSE", 7, font, BLACK, [...spots.filter(onHouse), ...spots]);
  }
  for (const o of p.others) {
    const c = at({ x: o.reduce((t, q) => t + q.x, 0) / o.length, y: o.reduce((t, q) => t + q.y, 0) / o.length });
    place("EXIST. BLDG", 6, font, BLACK, [0, 9, -9, 16, -16].map((dy) => ({ x: c.x, y: c.y + dy })), { optional: true });
  }
  // The front street's name, between the lot and its centerline; other streets' names beside theirs.
  if (front?.street?.trim()) {
    const m = at(frontMid);
    const down = streetFt ? [(Math.min(...below) + frontMid.y - minY) * k + 9, 13, 20, 28] : [16, 22, 28];
    place(front.street.trim().toUpperCase(), 9, bold, BLACK, down.flatMap((dy) => [0, 40, -40, 80, -80, 120, -120, 160, -160].map((dx) => ({ x: m.x + dx, y: m.y - dy }))));
  }
  const named = new Set([front?.street?.trim().toUpperCase()]);
  for (const s of p.sides) {
    const name = s.street?.trim().toUpperCase();
    if (!name || named.has(name)) continue;
    named.add(name);
    const m = at({ x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 });
    const out = m.x < cx ? -1 : 1;
    const half = bold.widthOfTextAtSize(safe(name), 8) / 2;
    place(name, 8, bold, BLACK, [10, 18, 28, 40, 55].flatMap((dx) => [0, 20, -20, 45, -45, 80, -80].map((dy) => ({ x: m.x + out * (half + dx), y: m.y + dy }))), { optional: true });
  }
  // Existing buildings' distances, beside the middle of their line or slid along it.
  for (const { d, l } of existing) {
    const len = Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y) || 1;
    const u = { x: (l.b.x - l.a.x) / len, y: (l.b.y - l.a.y) / len };
    const half = font.widthOfTextAtSize(safe(d.label), 6.5) / 2;
    const off = Math.abs(u.x) > 0.7 ? 6.5 : half + 4;
    const beside = [0.5, 0.35, 0.65, 0.2, 0.8].flatMap((t) => [1, -1, 1.8, -1.8].map((side) => ({ x: l.a.x + u.x * len * t - u.y * off * side, y: l.a.y + u.y * len * t + u.x * off * side })));
    // short lines: past the lot line or back over the building, then a widening ring
    const past = [half + 6, half + 14].flatMap((r) => [{ x: l.b.x + u.x * r, y: l.b.y + u.y * r }, { x: l.a.x - u.x * r, y: l.a.y - u.y * r }]);
    const ring = [12, 18, 26].flatMap((r) => Array.from({ length: 12 }, (_, i) => ({ x: (l.a.x + l.b.x) / 2 + Math.cos((i * Math.PI) / 6) * (r + half), y: (l.a.y + l.b.y) / 2 + Math.sin((i * Math.PI) / 6) * r })));
    const centers = [...beside, ...past, ...ring];
    place(d.label, 6.5, font, BLACK, centers, { own: l });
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
    place(s.label, 7, font, BLACK, centers, { optional: segLen < 30 });
  }
  // Scale bar, checkered like an engineer's, in the strip under the drawing.
  const unit = 36; // half an inch, so half the scale in feet
  const by = box.y + 5;
  for (let i = 0; i < 4; i++) page.drawRectangle({ x: box.x + 4 + i * unit, y: by, width: unit, height: 4, color: i % 2 ? rgb(1, 1, 1) : BLACK, borderColor: BLACK, borderWidth: 0.5 });
  for (const i of [0, 1, 2, 4]) {
    const t = `${(scale / 2) * i}${i === 4 ? " FT" : ""}`;
    page.drawText(t, { x: box.x + 4 + i * unit - font.widthOfTextAtSize(t, 6) / 2, y: by + 7, size: 6, font, color: BLACK });
  }
  // North arrow: a needle in a circle, half filled.
  const n = { x: box.x + box.w - 24, y: box.y + box.h - 24 };
  const nl = Math.hypot(p.north.x, p.north.y) || 1;
  const u = { x: p.north.x / nl, y: p.north.y / nl };
  const tip = { x: u.x * 13, y: u.y * 13 };
  const wing = (s: number) => ({ x: -u.x * 9 - u.y * 5 * s, y: -u.y * 9 + u.x * 5 * s });
  const notch = { x: -u.x * 5, y: -u.y * 5 };
  page.drawCircle({ x: n.x, y: n.y, size: 13, borderColor: BLACK, borderWidth: 0.6 });
  for (const s of [1, -1]) {
    const w = wing(s);
    page.drawSvgPath(`M ${tip.x} ${-tip.y} L ${w.x} ${-w.y} L ${notch.x} ${-notch.y} Z`, { x: n.x, y: n.y, color: s === 1 ? BLACK : rgb(1, 1, 1), borderColor: BLACK, borderWidth: 0.6 });
  }
  page.drawText("N", { x: n.x + u.x * 19 - 3.2, y: n.y + u.y * 19 - 3.2, size: 9, font: bold, color: BLACK });
  return { k, scale, labels, lotLines, shed: shedPts, box };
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
/** The drawing's part of the landscape sheet, left of the title block. */
const PLAN_BOX = { x: 30, y: 30, w: 538, h: 552 };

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
  const rules = rulesFor(row.jurisdiction) ?? RALEIGH;
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const what = spec.type === "shed" ? `Shed, ${spec.width}' x ${spec.depth}', ${spec.height}' tall` : `Fence, ${spec.height}' ${spec.style ?? ""} (about ${spec.length}')`;
  const date = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });
  // County records sometimes leave the city blank; the town whose rules apply stands in.
  const city = titleCase(parcel.city || rules.name);
  const where = `${titleCase(parcel.address)}, ${city}, NC ${parcel.zip ?? ""}`.trim();
  const phone = formatPhone(company.phone);
  const gaps = companyGaps(company);
  // An address without a street (just "NC" from onboarding) is left blank rather than printed.
  const companyAddress = company.address && /\d/.test(company.address) ? company.address : "";
  doc.setTitle(`Site plan, ${titleCase(parcel.address)}`);
  doc.setProducer("PermitDo");

  // ---------------------------------------------------------------- page 1: site plan (landscape letter)
  const p1 = doc.addPage([792, 612]);
  const { scale } = drawPlan(p1, plan, PLAN_BOX, font, bold);
  // Sheet border and title block, ruled into cells down the right side.
  const TB = { x: 576, w: 192, top: 588, bottom: 24 };
  p1.drawRectangle({ x: 24, y: TB.bottom, width: 744, height: TB.top - TB.bottom, borderColor: BLACK, borderWidth: 1.6 });
  p1.drawLine({ start: { x: TB.x, y: TB.bottom }, end: { x: TB.x, y: TB.top }, thickness: 1.2, color: BLACK });
  const rule = (at: number) => p1.drawLine({ start: { x: TB.x, y: at }, end: { x: TB.x + TB.w, y: at }, thickness: 0.5, color: BLACK });
  let ty = TB.top - 24;
  p1.drawText("SITE PLAN", { x: TB.x + 8, y: ty, size: 17, font: bold, color: BLACK });
  ty -= 15;
  for (const ln of wrap(font, where, 9, TB.w - 16)) {
    p1.drawText(ln, { x: TB.x + 8, y: ty, size: 9, font, color: BLACK });
    ty -= 11;
  }
  ty += 3;
  rule(ty);
  /** One row of the title block, split evenly when it holds two cells. */
  const cells = (row: [string, string][]) => {
    const w = TB.w / row.length;
    const lines = row.map(([, v]) => wrap(font, v, 8.5, w - 14));
    const h = 15 + Math.max(...lines.map((l) => l.length)) * 10.5;
    row.forEach(([label], i) => {
      const x = TB.x + i * w;
      p1.drawText(label.toUpperCase(), { x: x + 8, y: ty - 9, size: 5.5, font: bold, color: INK2 });
      lines[i].forEach((ln, j) => p1.drawText(ln, { x: x + 8, y: ty - 19.5 - j * 10.5, size: 8.5, font, color: BLACK }));
      if (i) p1.drawLine({ start: { x, y: ty }, end: { x, y: ty - h }, thickness: 0.5, color: BLACK });
    });
    ty -= h;
    rule(ty);
  };
  cells([["Proposed work", what]]);
  cells([["Owner", titleCase(parcel.owner)]]);
  cells([["PIN", parcel.pin], ["Zoning", parcel.zoning ? `${parcel.zoning.code}` : "Not found"]]);
  cells([["Lot area", `${Math.round(parcel.acres * 43560).toLocaleString()} sq ft (${parcel.acres.toFixed(2)} ac)`]]);
  cells([["Contractor", company.name]]);
  cells([["License", company.license ?? "Not entered"], ["Date", date]]);
  // Legend: only what's on this sheet.
  p1.drawText("LEGEND", { x: TB.x + 8, y: ty - 9, size: 5.5, font: bold, color: INK2 });
  let ly = ty - 21;
  const key = (label: string, draw: (x: number, y: number) => void) => {
    draw(TB.x + 8, ly);
    p1.drawText(label, { x: TB.x + 62, y: ly - 2.5, size: 7.5, font, color: BLACK });
    ly -= 14;
  };
  const swatch = (x: number, at: number) => [{ x, y: at - 4 }, { x: x + 46, y: at - 4 }, { x: x + 46, y: at + 4 }, { x, y: at + 4 }];
  key("Property line", (x, at) => propertyLine(p1, { x, y: at }, { x: x + 46, y: at }));
  if (plan.streets?.length) key("Street centerline", (x, at) => p1.drawLine({ start: { x, y: at }, end: { x: x + 46, y: at }, thickness: 0.5, color: INK2, dashArray: [16, 4, 4, 4] }));
  if (plan.house || plan.others.length)
    key("Existing building", (x, at) => {
      drawHatch(p1, swatch(x, at), 4);
      p1.drawRectangle({ x, y: at - 4, width: 46, height: 8, borderColor: BLACK, borderWidth: 0.8 });
    });
  if (plan.shed) key("Proposed structure", (x, at) => p1.drawRectangle({ x, y: at - 4, width: 46, height: 8, color: NEW_WORK, borderColor: BLACK, borderWidth: 1.4 }));
  if (plan.fence) key("Proposed fence", (x, at) => fenceLine(p1, { x, y: at }, { x: x + 46, y: at }));
  ty = ly + 4;
  rule(ty);
  p1.drawText("NOTES", { x: TB.x + 8, y: ty - 9, size: 5.5, font: bold, color: INK2 });
  let ny = ty - 19;
  // What the county's maps don't have is said, not guessed at on the drawing.
  const notes = [rules.dataNote, "Driveways, easements, wells, septic systems and utilities are not in the map data and are not shown. Mark any that apply before filing."];
  notes.forEach((t, i) => {
    wrap(font, `${i + 1}. ${t}`, 7, TB.w - 16).forEach((ln) => {
      p1.drawText(ln, { x: TB.x + 8, y: ny, size: 7, font, color: BLACK });
      ny -= 8.8;
    });
    ny -= 3;
  });
  // Scale, at the foot of the title block.
  rule(TB.bottom + 34);
  p1.drawText("SCALE", { x: TB.x + 8, y: TB.bottom + 24, size: 5.5, font: bold, color: INK2 });
  p1.drawText(`1" = ${scale}'`, { x: TB.x + 8, y: TB.bottom + 8, size: 12, font: bold, color: BLACK });
  p1.drawText("printed full size on 8.5 x 11", { x: TB.x + 82, y: TB.bottom + 9, size: 7, font, color: INK2 });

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
  // No permit for this job in this town: the package is the plan and the rules check, nothing to file.
  const ctx = { zoning: parcel.zoning?.code ?? null, heatedArea: parcel.heatedArea, inTownLimits: parcel.inTown ?? null, streetClasses: parcel.streetClasses ?? null };
  const noFiling =
    spec.type === "shed"
      ? nothingToFile(rules, { type: "shed", spec: spec.width && spec.depth ? { width: spec.width, depth: spec.depth, height: spec.height } : null, ctx })
      : nothingToFile(rules, { type: "fence", lot: row.lot ? analyzeLot(row.lot) : null, segs: plan.fence?.segments ?? null, height: spec.height, ctx });
  text(noFiling ? `${spec.type === "shed" ? "Shed" : "Fence"} summary` : "Permit summary", { size: 16, f: bold, gap: 6 });
  text(`${what} at ${titleCase(parcel.address)}, ${city}`, { gap: 8 });
  for (const s of summary) text(`- ${s}`, { size: 9.5 });
  y -= 8;
  text(`Rules checked (${rules.ordinance.replace(/^the /, "")})`, { size: 12, f: bold, gap: 4 });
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
  text(noFiling ? `No permit to file in ${rules.name}` : `How to file in ${rules.name}`, { size: 12, f: bold, gap: 4 });
  rules.filing[spec.type].forEach((s, i) => text(`${i + 1}. ${s}`, { size: 9.5 }));
  y -= 8;
  if (!noFiling) text("Values for the application", { size: 12, f: bold, gap: 4 });
  const vals = [
    ["Project address", where],
    ["Property owner", titleCase(parcel.owner)],
    ["PIN", parcel.pin],
    ["Type of work", spec.type === "fence" ? "Fence" : "Accessory structure (shed)"],
    ["Project description", projectDescription(input)],
    ["Construction cost", spec.valueCents != null ? `$${(spec.valueCents / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}` : "Not given"],
    ["Contractor", `${company.name}${company.license ? `, NC license ${company.license}` : ""}`],
    ...(parcel.overlays.length ? [["Overlay district", parcel.overlays.map((o) => o.name).join("; ")]] : []),
    ...(spec.type === "shed" && spec.width && spec.depth ? [["New square feet", String(spec.width * spec.depth)]] : []),
  ];
  if (!noFiling) {
    for (const [k, v] of vals) text(`${k}: ${v}`, { size: 9.5 });
    y -= 6;
  }
  // What PermitDo can't know: the contractor fills these in (and anything missing from Settings).
  // Fences file online, and "How to file" above already says what to do there.
  const byHand = [
    ...(gaps.length ? [`From your company settings (add them in PermitDo Settings and download again to have them filled): ${gaps.join(", ")}`] : []),
    ...(spec.type === "shed" || !rules.form ? rules.byHand[spec.type] : []),
  ];
  if (byHand.length) {
    text(noFiling ? "Before you build, check" : "Before you file, fill in by hand", { size: 12, f: bold, gap: 4 });
    for (const s of byHand) text(`- ${s}`, { size: 9.5, color: s.startsWith("From your company") ? FAIL : INK });
    y -= 6;
  }
  text(`Rules as published in ${rules.ordinance}, checked ${date}. ${noFiling ? "PermitDo checks the plan against the rules; the contractor reviews it" : "PermitDo prepares the paperwork; the contractor reviews, signs and files it"}, and is responsible for the work.`, { size: 8, color: INK2 });

  // ---------------------------------------------------------------- the city's own application (Raleigh sheds)
  if (spec.type === "shed" && rules.form === "raleigh-residential") {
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
          "Project Address": where,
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
