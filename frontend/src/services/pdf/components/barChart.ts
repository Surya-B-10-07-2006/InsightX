import type { jsPDF } from 'jspdf';
import { C, PAGE, T } from '../theme';
import { drawRect, drawLine, drawText } from '../layout';
import { sanitize } from '../validate';

export interface BarItem {
  label: string;
  value: number;   // signed SHAP impact
}

/**
 * Draws a diverging horizontal bar chart.
 * x, y = top-left of chart area; w, h = dimensions.
 * Returns the y coordinate after the chart.
 */
export function drawBarChart(
  doc: jsPDF,
  x: number, y: number,
  w: number, h: number,
  items: BarItem[],
  title: string,
): number {
  if (!items.length) {
    drawText(doc, title, x, y + 5, T.SMALL, C.MUTED, true);
    drawText(doc, 'No drivers in this group for this model run.', x, y + 12, T.BODY, C.MUTED);
    return y + 18;
  }

  drawText(doc, title, x, y + 5, T.SMALL, C.NAVY, true);
  y += 8;

  const labelW = 68;
  const barAreaX = x + labelW;
  const barAreaW = w - labelW - 20;
  const rowH = 7;
  const maxAbs = Math.max(...items.map(i => Math.abs(i.value)), 0.001);
  const zeroX = barAreaX + barAreaW / 2;

  // Zero line
  drawLine(doc, zeroX, y, zeroX, y + items.length * rowH, C.BORDER, 0.2);

  items.forEach((item, i) => {
    const ry = y + i * rowH;
    const barLen = (Math.abs(item.value) / maxAbs) * (barAreaW / 2);
    const isPos = item.value >= 0;
    const barX = isPos ? zeroX : zeroX - barLen;
    const barColor = isPos ? C.BAR_POS : C.BAR_NEG;

    // Row bg
    drawRect(doc, x, ry, w - 20, rowH - 1, i % 2 === 0 ? C.PALE : C.WHITE);
    // Bar
    if (barLen > 0.3) drawRect(doc, barX, ry + 1.5, barLen, rowH - 4, barColor);
    // Label
    drawText(doc, sanitize(item.label), x + 2, ry + 5.2, T.SMALL, C.INK);
    // Value
    const valStr = (item.value >= 0 ? '+' : '') + item.value.toFixed(3);
    drawText(doc, valStr, x + w - 18, ry + 5.2, T.CAPTION, isPos ? C.RED : C.GREEN, true, 'right');
  });

  const totalH = items.length * rowH;
  // Axis labels
  drawText(doc, '← Reduces risk', barAreaX + 2, y + totalH + 5, T.CAPTION, C.GREEN, true);
  drawText(doc, 'Increases risk →', barAreaX + barAreaW - 2, y + totalH + 5, T.CAPTION, C.RED, true, 'right');

  return y + totalH + 10;
}
