import type { jsPDF } from 'jspdf';
import { C, PAGE, T, type RGB } from './theme';
import { sanitize } from './validate';

// ── Audit log entry ───────────────────────────────────────────────────────────
export interface TextEntry {
  text: string;
  x: number; y: number; w: number; h: number;
  page: number;
}

function audit(doc: jsPDF): TextEntry[] {
  const d = doc as unknown as { __ixLog?: TextEntry[] };
  if (!d.__ixLog) d.__ixLog = [];
  return d.__ixLog;
}

export function getAuditLog(doc: jsPDF): TextEntry[] {
  return (doc as unknown as { __ixLog?: TextEntry[] }).__ixLog || [];
}

// ── Primitives ────────────────────────────────────────────────────────────────
export function drawRect(doc: jsPDF, x: number, y: number, w: number, h: number, fill: RGB, stroke?: RGB) {
  doc.setFillColor(...fill);
  if (stroke) { doc.setDrawColor(...stroke); doc.setLineWidth(0.2); doc.rect(x, y, w, h, 'FD'); }
  else doc.rect(x, y, w, h, 'F');
}

export function drawLine(doc: jsPDF, x1: number, y1: number, x2: number, y2: number, color: RGB = C.BORDER, lw = 0.2) {
  doc.setDrawColor(...color);
  doc.setLineWidth(lw);
  doc.line(x1, y1, x2, y2);
}

export function drawText(
  doc: jsPDF,
  value: unknown,
  x: number, y: number,
  size: number = T.BODY,
  color: RGB = C.INK,
  bold = false,
  align: 'left' | 'center' | 'right' = 'left',
  maxW?: number,
): number {
  const s = sanitize(value);
  if (!s) return y;
  doc.setFont('helvetica', bold ? 'bold' : 'normal');
  doc.setFontSize(size);
  doc.setTextColor(...color);

  const lineH = size * T.LINE_H * 0.352778; // pt → mm
  if (maxW) {
    const lines = doc.splitTextToSize(s, maxW) as string[];
    lines.forEach((l, i) => {
      const tx = align === 'right' ? x : align === 'center' ? x : x;
      doc.text(l, tx, y + i * lineH, { align });
      const w = doc.getTextWidth(l);
      const ex = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
      audit(doc).push({ text: l, x: ex, y: y + i * lineH - lineH, w, h: lineH,
        page: (doc as unknown as { internal: { getCurrentPageInfo(): { pageNumber: number } } }).internal.getCurrentPageInfo().pageNumber });
    });
    return y + lines.length * lineH;
  }

  doc.text(s, x, y, { align });
  const w = doc.getTextWidth(s);
  const ex = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
  audit(doc).push({ text: s, x: ex, y: y - size * 0.352778, w, h: lineH,
    page: (doc as unknown as { internal: { getCurrentPageInfo(): { pageNumber: number } } }).internal.getCurrentPageInfo().pageNumber });
  return y + lineH;
}

// ── Page chrome ───────────────────────────────────────────────────────────────
let _totalPages = 0;
export function setTotalPages(n: number) { _totalPages = n; }

export function addPage(doc: jsPDF, pageNum: number, title: string, analyzedAt: string, revision: string) {
  if (pageNum > 1) doc.addPage();
  // Header band
  drawRect(doc, 0, 0, PAGE.W, PAGE.HEADER_H, C.NAVY);
  drawText(doc, 'InsightX  /  Repository Risk Assessment', PAGE.ML, 11.5, T.SMALL, C.WHITE, true);
  drawText(doc, title, PAGE.W - PAGE.ML, 11.5, T.SMALL, C.WHITE, true, 'right');

  // Footer hairline
  drawLine(doc, PAGE.ML, PAGE.FOOTER_Y, PAGE.W - PAGE.ML, PAGE.FOOTER_Y, C.BORDER, 0.15);
  drawText(doc, 'CONFIDENTIAL', PAGE.ML, PAGE.FOOTER_Y + 5, T.CAPTION, C.MUTED, true);

  const center = sanitize(analyzedAt) || '';
  const rev = sanitize(revision) ? `  ·  rev ${sanitize(revision)}` : '';
  drawText(doc, center + rev, PAGE.W / 2, PAGE.FOOTER_Y + 5, T.CAPTION, C.MUTED, false, 'center');

  const pageLabel = _totalPages > 0 ? `${pageNum} of ${_totalPages}` : String(pageNum);
  drawText(doc, `Page ${pageLabel}`, PAGE.W - PAGE.ML, PAGE.FOOTER_Y + 5, T.CAPTION, C.MUTED, true, 'right');
}

// ── Column helpers ────────────────────────────────────────────────────────────
/** Split CONTENT_W into n equal columns with gutters */
export function colX(col: number, totalCols = 1): number {
  const colW = (PAGE.CONTENT_W - PAGE.GUTTER * (totalCols - 1)) / totalCols;
  return PAGE.ML + col * (colW + PAGE.GUTTER);
}
export function colW(span: number, totalCols = 1): number {
  const unit = (PAGE.CONTENT_W - PAGE.GUTTER * (totalCols - 1)) / totalCols;
  return unit * span + PAGE.GUTTER * (span - 1);
}

// ── Section heading ───────────────────────────────────────────────────────────
export function sectionHeading(doc: jsPDF, y: number, label: string): number {
  drawText(doc, label, PAGE.ML, y, T.H2 as number, C.NAVY, true);
  drawLine(doc, PAGE.ML, y + 2, PAGE.ML + PAGE.CONTENT_W, y + 2, C.BORDER, 0.15);
  return y + 7;
}

// ── Callout box ───────────────────────────────────────────────────────────────
export function callout(doc: jsPDF, y: number, message: string, color: RGB, tint: RGB, w = PAGE.CONTENT_W): number {
  const lineH = T.BODY * T.LINE_H * 0.352778;
  const lines = doc.splitTextToSize(sanitize(message), w - 10) as string[];
  const h = lines.length * lineH + 6;
  drawRect(doc, PAGE.ML, y, w, h, tint, color);
  drawRect(doc, PAGE.ML, y, 2, h, color);
  lines.forEach((l, i) => drawText(doc, l, PAGE.ML + 6, y + 4 + i * lineH, T.BODY, C.INK));
  return y + h + 4;
}
