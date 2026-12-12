import type { jsPDF } from 'jspdf';
import { C, PAGE, T, severityColor, severityTint } from '../theme';
import { drawRect, drawText, addPage, sectionHeading } from '../layout';
import { drawChip } from '../components/chip';
import type { ValidationWarning } from '../validate';

export function renderAppendix(
  doc: jsPDF,
  warnings: ValidationWarning[],
  pageNum: number,
  analyzedAt: string,
  revision: string,
) {
  addPage(doc, pageNum, 'Data quality notes', analyzedAt, revision);

  let y = PAGE.MT + 2;
  y = sectionHeading(doc, y, 'Appendix — Data quality notes');

  if (!warnings.length) {
    drawText(doc, 'No data quality issues were detected during pre-render validation.', PAGE.ML, y + 8, T.BODY, C.GREEN, true);
    return;
  }

  const lineH = T.BODY * T.LINE_H * 0.352778;

  warnings.forEach((w, i) => {
    if (y > PAGE.FOOTER_Y - 16) return; // overflow guard

    const sevMap: Record<string, [typeof C.RED, typeof C.RED_TINT]> = {
      ERROR: [C.RED,   C.RED_TINT],
      WARN:  [C.AMBER, C.AMBER_TINT],
      INFO:  [C.BLUE,  C.BLUE_TINT],
    };
    const [col, tint] = sevMap[w.severity] || [C.MUTED, C.PALE];

    // Row bg
    drawRect(doc, PAGE.ML, y, PAGE.CONTENT_W, 14, i % 2 === 0 ? C.PALE : C.WHITE);

    // Severity chip
    drawChip(doc, PAGE.ML + 2, y + 9, w.severity, col, tint);

    // Code
    drawText(doc, w.code, PAGE.ML + 22, y + 9, T.SMALL, C.MUTED, true);

    // Message (wrapped)
    const lines = doc.splitTextToSize(w.message, PAGE.CONTENT_W - 70) as string[];
    lines.slice(0, 2).forEach((l, li) =>
      drawText(doc, l, PAGE.ML + 70, y + 6 + li * lineH, T.BODY, C.INK));

    y += 16;
  });
}
