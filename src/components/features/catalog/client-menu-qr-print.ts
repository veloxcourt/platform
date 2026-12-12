import { jsPDF } from "jspdf";

const PAGE_W_MM = 210;
const PAGE_H_MM = 297;
const MARGIN_MM = 15;
const INNER_W_MM = PAGE_W_MM - MARGIN_MM * 2;
const INNER_H_MM = PAGE_H_MM - MARGIN_MM * 2;
const MIN_QR_MM = 28;
const PT_TO_MM = 25.4 / 72;

export const QR_PRINT_LAYOUTS = [
  { cols: 1, rows: 1 },
  { cols: 2, rows: 2 },
  { cols: 2, rows: 3 },
  { cols: 2, rows: 4 },
  { cols: 3, rows: 3 },
  { cols: 3, rows: 4 },
  { cols: 3, rows: 5 },
  { cols: 4, rows: 4 },
  { cols: 4, rows: 5 },
  { cols: 4, rows: 6 },
] as const;

export type QrPrintLayout = (typeof QR_PRINT_LAYOUTS)[number];

type Rgb = [number, number, number];

type Line = {
  text: string;
  size: number;
  bold: boolean;
  color: Rgb;
};

type CellPlan = {
  cellW: number;
  cellH: number;
  qr: number;
  above: Line[];
  below: Line[];
  gap: number;
  blockH: number;
};

export type MenuQrSheetInput = {
  cols: number;
  rows: number;
  clubName: string;
  title: string;
  lead: string;
  href: string;
  qrDataUrl: string;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function lineHeight(size: number) {
  return size * PT_TO_MM * 1.25;
}

function linesHeight(lines: Line[]) {
  return lines.reduce((sum, line, index) => {
    return sum + lineHeight(line.size) + (index < lines.length - 1 ? 0.5 : 0);
  }, 0);
}

function ellipsize(doc: jsPDF, text: string, maxWidth: number) {
  if (doc.getTextWidth(text) <= maxWidth) return text;
  let value = text;
  while (value.length > 1 && doc.getTextWidth(`${value}...`) > maxWidth) {
    value = value.slice(0, -1);
  }
  return `${value}...`;
}

function wrapLines(
  doc: jsPDF,
  text: string,
  size: number,
  width: number,
  bold: boolean,
): string[] {
  doc.setFont("helvetica", bold ? "bold" : "normal");
  doc.setFontSize(size);
  if (doc.getTextWidth(text) <= width) return [text];
  const wrapped = doc.splitTextToSize(text, width);
  const rows = (Array.isArray(wrapped) ? wrapped : [wrapped]).filter(Boolean);
  const fitted: string[] = [];
  for (const row of rows) {
    if (doc.getTextWidth(row) <= width) {
      fitted.push(row);
      continue;
    }
    let current = "";
    for (const char of row) {
      const next = current + char;
      if (current && doc.getTextWidth(next) > width) {
        fitted.push(current);
        current = char;
      } else {
        current = next;
      }
    }
    if (current) fitted.push(current);
  }
  return fitted;
}

function fitLines(
  doc: jsPDF,
  text: string,
  size: number,
  width: number,
  maxLines: number,
  bold: boolean,
  color: Rgb,
  allowEllipsis: boolean,
): Line[] | null {
  const rows = wrapLines(doc, text.trim(), size, width, bold);
  if (rows.length === 0) return [];
  if (rows.length > maxLines && !allowEllipsis) return null;
  const visible = rows.slice(0, maxLines);
  if (rows.length > maxLines) {
    visible[visible.length - 1] = ellipsize(
      doc,
      visible[visible.length - 1] ?? "",
      width,
    );
  }
  return visible.map((value) => ({ text: value, size, bold, color }));
}

function planCell(
  doc: jsPDF,
  cellW: number,
  cellH: number,
  input: MenuQrSheetInput,
): CellPlan {
  const inset = clamp(Math.min(cellW, cellH) * 0.05, 1.4, 5);
  const maxW = cellW - inset * 2;
  const maxH = cellH - inset * 2;
  const gap = cellH >= 80 ? 2.4 : 1.2;
  const clubSize = clamp(cellW / 16, 7, 11);
  const titleSize = clamp(cellW / 9, 8, 20);
  const leadSize = clamp(cellW / 18, 7, 11);
  const urlSize = clamp(cellW / 22, 6.5, 9);

  const attempts = [
    { club: true, title: true, lead: true, url: true },
    { club: true, title: true, lead: true, url: false },
    { club: true, title: true, lead: false, url: true },
    { club: true, title: true, lead: false, url: false },
    { club: true, title: false, lead: false, url: false },
    { club: false, title: false, lead: false, url: false },
  ];

  for (const flags of attempts) {
    const above: Line[] = [];
    const below: Line[] = [];
    if (flags.club && input.clubName.trim()) {
      const lines = fitLines(
        doc,
        input.clubName,
        clubSize,
        maxW,
        1,
        false,
        [90, 90, 90],
        true,
      );
      if (!lines) continue;
      above.push(...lines);
    }
    if (flags.title && input.title.trim()) {
      const lines = fitLines(
        doc,
        input.title,
        titleSize,
        maxW,
        2,
        true,
        [17, 17, 17],
        false,
      );
      if (!lines) continue;
      above.push(...lines);
    }
    if (flags.lead && input.lead.trim()) {
      const lines = fitLines(
        doc,
        input.lead,
        leadSize,
        maxW,
        2,
        false,
        [45, 45, 45],
        false,
      );
      if (!lines) continue;
      below.push(...lines);
    }
    if (flags.url && input.href.trim()) {
      const lines = fitLines(
        doc,
        input.href,
        urlSize,
        maxW,
        1,
        false,
        [70, 70, 70],
        false,
      );
      if (!lines) continue;
      below.push(...lines);
    }

    const aboveH = linesHeight(above);
    const belowH = linesHeight(below);
    const gaps = (above.length > 0 ? gap : 0) + (below.length > 0 ? gap : 0);
    const qr = Math.min(maxW, maxH - aboveH - belowH - gaps);
    const blockH = aboveH + belowH + gaps + qr;
    if (qr < MIN_QR_MM || blockH > maxH + 0.05) continue;
    return { cellW, cellH, qr, above, below, gap, blockH };
  }

  const qr = Math.min(maxW, maxH);
  return {
    cellW,
    cellH,
    qr,
    above: [],
    below: [],
    gap: 0,
    blockH: qr,
  };
}

function drawLines(
  doc: jsPDF,
  lines: Line[],
  x: number,
  top: number,
  cellW: number,
) {
  let y = top;
  lines.forEach((line, index) => {
    doc.setFont("helvetica", line.bold ? "bold" : "normal");
    doc.setFontSize(line.size);
    doc.setTextColor(line.color[0], line.color[1], line.color[2]);
    doc.text(line.text, x + cellW / 2, y, {
      align: "center",
      baseline: "top",
    });
    y += lineHeight(line.size);
    if (index < lines.length - 1) y += 0.5;
  });
  return y;
}

function drawCell(
  doc: jsPDF,
  x: number,
  y: number,
  plan: CellPlan,
  qrDataUrl: string,
) {
  let cursor = y + (plan.cellH - plan.blockH) / 2;
  if (plan.above.length > 0) {
    cursor = drawLines(doc, plan.above, x, cursor, plan.cellW);
    cursor += plan.gap;
  }
  doc.addImage(
    qrDataUrl,
    "PNG",
    x + (plan.cellW - plan.qr) / 2,
    cursor,
    plan.qr,
    plan.qr,
    "menu-qr",
    "FAST",
  );
  cursor += plan.qr;
  if (plan.below.length > 0) {
    cursor += plan.gap;
    drawLines(doc, plan.below, x, cursor, plan.cellW);
  }
}

function buildMenuQrPdf(input: MenuQrSheetInput) {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });
  doc.setProperties({ title: input.title || "Menú" });

  const cellW = INNER_W_MM / input.cols;
  const cellH = INNER_H_MM / input.rows;
  const multi = input.cols * input.rows > 1;
  if (multi) {
    doc.setDrawColor(160);
    doc.setLineWidth(0.2);
    doc.setLineDashPattern([1.1, 0.9], 0);
    for (let col = 0; col <= input.cols; col += 1) {
      const x = MARGIN_MM + col * cellW;
      doc.line(x, MARGIN_MM, x, MARGIN_MM + INNER_H_MM);
    }
    for (let row = 0; row <= input.rows; row += 1) {
      const y = MARGIN_MM + row * cellH;
      doc.line(MARGIN_MM, y, MARGIN_MM + INNER_W_MM, y);
    }
    doc.setLineDashPattern([], 0);
  }

  const plan = planCell(doc, cellW, cellH, input);
  for (let row = 0; row < input.rows; row += 1) {
    for (let col = 0; col < input.cols; col += 1) {
      drawCell(
        doc,
        MARGIN_MM + col * cellW,
        MARGIN_MM + row * cellH,
        plan,
        input.qrDataUrl,
      );
    }
  }
  return doc;
}

function openAndPrint(doc: jsPDF) {
  const url = URL.createObjectURL(doc.output("blob"));
  const popup = window.open(url, "_blank");
  if (!popup) {
    URL.revokeObjectURL(url);
    throw new Error("popup-blocked");
  }
  let printed = false;
  const print = () => {
    if (printed || popup.closed) return;
    printed = true;
    popup.focus();
    popup.print();
  };
  popup.addEventListener("load", () => {
    window.setTimeout(print, 300);
  });
  window.setTimeout(print, 1200);
  window.setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
}

export function printMenuQrSheet(input: MenuQrSheetInput) {
  openAndPrint(buildMenuQrPdf(input));
}
