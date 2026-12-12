import type { jsPDF } from 'jspdf';
import { C, PAGE, T } from '../theme';
import { drawRect, drawLine, drawText } from '../layout';

export interface ForecastPoint {
  day: number;
  value: number;
}

/**
 * Draws a simple connected-dot forecast chart.
 * Returns y after the chart.
 */
export function drawForecastChart(
  doc: jsPDF,
  x: number, y: number,
  w: number, h: number,
  points: ForecastPoint[],
  unitLabel: string,
): number {
  if (!points.length) {
    drawText(doc, 'No forecast data available.', x, y + 8, T.BODY, C.MUTED);
    return y + 14;
  }

  const padL = 10, padR = 8, padT = 6, padB = 14;
  const plotX = x + padL;
  const plotY = y + padT;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxVal = Math.max(...points.map(p => p.value), 1);
  const minVal = 0;

  // Background
  drawRect(doc, x, y, w, h, C.PALE);

  // Grid lines (4 horizontal)
  for (let g = 0; g <= 4; g++) {
    const gy = plotY + plotH - (g / 4) * plotH;
    drawLine(doc, plotX, gy, plotX + plotW, gy, C.BORDER, 0.15);
    const gVal = ((g / 4) * maxVal).toFixed(1);
    drawText(doc, gVal, x + padL - 2, gy + 1.5, T.CAPTION, C.MUTED, false, 'right');
  }

  // Plot points and connecting lines
  const pts = points.map((p, i) => ({
    px: plotX + (i / Math.max(points.length - 1, 1)) * plotW,
    py: plotY + plotH - ((p.value - minVal) / (maxVal - minVal)) * plotH,
    p,
  }));

  // Lines
  for (let i = 1; i < pts.length; i++) {
    doc.setDrawColor(...C.BLUE);
    doc.setLineWidth(0.5);
    doc.line(pts[i - 1].px, pts[i - 1].py, pts[i].px, pts[i].py);
  }

  // Dots + labels
  pts.forEach(({ px, py, p }) => {
    drawRect(doc, px - 1.2, py - 1.2, 2.4, 2.4, C.BLUE);
    drawText(doc, String(p.day) + 'd', px, plotY + plotH + 5, T.CAPTION, C.MUTED, false, 'center');
    drawText(doc, p.value.toFixed(1), px, py - 2.5, T.CAPTION, C.NAVY, true, 'center');
  });

  // Unit label
  drawText(doc, unitLabel, x + w / 2, y + h + 2, T.CAPTION, C.MUTED, false, 'center');

  return y + h + 8;
}
