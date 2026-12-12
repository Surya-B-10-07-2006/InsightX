import type { jsPDF } from 'jspdf';
import { T, type RGB } from '../theme';
import { drawRect, drawText } from '../layout';

export function drawChip(
  doc: jsPDF,
  x: number, y: number,
  label: string,
  color: RGB,
  tint: RGB,
): number {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(T.SMALL);
  const tw = doc.getTextWidth(label);
  const pw = tw + 6;
  const ph = 5.5;
  drawRect(doc, x, y - 4, pw, ph, tint, color);
  drawText(doc, label, x + 3, y, T.SMALL, color, true);
  return pw; // return width so caller can advance x
}
