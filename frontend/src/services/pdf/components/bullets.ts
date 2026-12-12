import type { jsPDF } from 'jspdf';
import { C, PAGE, T, type RGB } from '../theme';
import { drawText } from '../layout';
import { sanitize } from '../validate';

/**
 * Renders a bullet list. Returns y after the last bullet.
 */
export function drawBullets(
  doc: jsPDF,
  y: number,
  items: unknown[],
  w = PAGE.CONTENT_W,
  color: RGB = C.INK,
  bulletColor: RGB = C.BLUE,
): number {
  const lineH = T.BODY * T.LINE_H * 0.352778;
  let yy = y;
  for (const item of items) {
    const s = sanitize(item);
    if (!s) continue;
    drawText(doc, '•', PAGE.ML, yy, T.BODY, bulletColor, true);
    const lines = doc.splitTextToSize(s, w - 8) as string[];
    lines.forEach((l, i) => drawText(doc, l, PAGE.ML + 6, yy + i * lineH, T.BODY, color));
    yy += lines.length * lineH + 3;
  }
  return yy;
}
