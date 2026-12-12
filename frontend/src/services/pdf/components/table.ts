import type { jsPDF } from 'jspdf';
import { C, PAGE, T, type RGB } from '../theme';
import { sanitize } from '../validate';
import { drawRect, drawLine, drawText } from '../layout';

export interface ColDef {
  header: string;
  width: number;           // relative weight
  align?: 'left' | 'center' | 'right';
  color?: RGB;
}

const ROW_H = 9;
const HEAD_H = 10;

function scaleWidths(cols: ColDef[], totalW: number): number[] {
  const sum = cols.reduce((s, c) => s + c.width, 0);
  return cols.map(c => (c.width / sum) * totalW);
}

export function drawTable(
  doc: jsPDF,
  y: number,
  cols: ColDef[],
  rows: (string | null | undefined)[][],
  totalW = PAGE.CONTENT_W,
): number {
  // Filter columns that have at least one non-empty value
  const visible = cols
    .map((c, i) => ({ c, i }))
    .filter(({ i }) => rows.some(r => sanitize(r[i])));
  if (!visible.length) return y;

  const visibleCols = visible.map(v => v.c);
  const widths = scaleWidths(visibleCols, totalW);

  const drawHeader = (yy: number) => {
    let x = PAGE.ML;
    drawRect(doc, PAGE.ML, yy, totalW, HEAD_H, C.NAVY);
    visibleCols.forEach((col, i) => {
      const a = col.align || 'left';
      const tx = a === 'right' ? x + widths[i] - 3 : a === 'center' ? x + widths[i] / 2 : x + 3;
      drawText(doc, col.header, tx, yy + 7, T.SMALL, C.WHITE, true, a);
      x += widths[i];
    });
    return yy + HEAD_H;
  };

  y = drawHeader(y);

  rows.forEach((row, ri) => {
    const cleaned = visible.map(v => sanitize(row[v.i]));
    if (!cleaned.some(Boolean)) return;

    // Measure max lines in this row
    let maxLines = 1;
    visibleCols.forEach((col, i) => {
      if (!cleaned[i]) return;
      const lines = doc.splitTextToSize(cleaned[i], widths[i] - 6) as string[];
      maxLines = Math.max(maxLines, lines.length);
    });
    const rh = Math.max(ROW_H, maxLines * T.BODY * T.LINE_H * 0.352778 + 4);

    // Page break with repeating header
    if (y + rh > PAGE.FOOTER_Y - 4) {
      doc.addPage();
      y = PAGE.MT;
      y = drawHeader(y);
    }

    drawRect(doc, PAGE.ML, y, totalW, rh, ri % 2 === 0 ? C.PALE : C.WHITE);
    doc.setDrawColor(...C.BORDER); doc.setLineWidth(0.15);
    doc.rect(PAGE.ML, y, totalW, rh, 'D');

    let x = PAGE.ML;
    visibleCols.forEach((col, i) => {
      const a = col.align || 'left';
      const cellColor = col.color || C.INK;
      const lines = doc.splitTextToSize(cleaned[i] || '', widths[i] - 6) as string[];
      const lineH = T.BODY * T.LINE_H * 0.352778;
      lines.forEach((l, li) => {
        const tx = a === 'right' ? x + widths[i] - 3 : a === 'center' ? x + widths[i] / 2 : x + 3;
        drawText(doc, l, tx, y + 6 + li * lineH, T.BODY, cellColor, false, a);
      });
      x += widths[i];
    });
    y += rh;
  });

  return y + 3;
}
