import type { jsPDF } from 'jspdf';
import { T, type RGB, bandColor, bandTint, type Band } from '../theme';
import { drawRect, drawText } from '../layout';

/**
 * Draws a simple arc-style score ring using a filled-sector approximation
 * (jsPDF has no native arc fill, so we use a thick-stroke circle segment
 * drawn as a series of short lines — a clean approach without canvas).
 *
 * cx, cy = centre; r = outer radius (mm); score 0-100; band for color.
 */
export function drawGauge(
  doc: jsPDF,
  cx: number, cy: number,
  r: number,
  score: number | null | undefined,
  band: Band,
): void {
  const s = score ?? 0;
  const color: RGB = bandColor(band);
  const tint: RGB = bandTint(band);
  const thickness = r * 0.28;
  const innerR = r - thickness;
  const steps = 120;
  const startAngle = -Math.PI * 0.75;   // 225° (bottom-left)
  const sweepTotal = Math.PI * 1.5;     // 270° sweep
  const filled = sweepTotal * (s / 100);

  // Background arc (PALE)
  doc.setDrawColor(210, 218, 228);
  doc.setLineWidth(thickness);
  for (let i = 0; i <= steps; i++) {
    const a = startAngle + (sweepTotal / steps) * i;
    const x = cx + Math.cos(a) * (innerR + thickness / 2);
    const y = cy + Math.sin(a) * (innerR + thickness / 2);
    if (i === 0) doc.moveTo(x, y);
    else doc.lineTo(x, y);
  }
  doc.stroke();

  // Filled arc (band color)
  if (s > 0) {
    doc.setDrawColor(...color);
    doc.setLineWidth(thickness);
    const filledSteps = Math.max(1, Math.round(steps * (s / 100)));
    for (let i = 0; i <= filledSteps; i++) {
      const a = startAngle + (sweepTotal / steps) * i;
      const x = cx + Math.cos(a) * (innerR + thickness / 2);
      const y = cy + Math.sin(a) * (innerR + thickness / 2);
      if (i === 0) doc.moveTo(x, y);
      else doc.lineTo(x, y);
    }
    doc.stroke();
  }

  // Centre: score number
  const scoreStr = score != null ? String(Math.round(s)) : '—';
  drawText(doc, scoreStr, cx, cy + 2, T.H1, color, true, 'center');
  drawText(doc, 'of 100', cx, cy + 7, T.CAPTION, [92, 108, 124], false, 'center');

  // Band chip below ring
  const chipW = 22;
  drawRect(doc, cx - chipW / 2, cy + r + 1, chipW, 6, tint);
  drawText(doc, band, cx, cy + r + 5.5, T.CAPTION, color, true, 'center');
}
