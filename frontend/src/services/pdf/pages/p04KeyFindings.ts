import type { jsPDF } from 'jspdf';
import type { DashboardData } from '../../../types';
import { C, PAGE, T, severityColor, severityTint } from '../theme';
import { drawRect, drawLine, drawText, addPage, sectionHeading } from '../layout';
import { drawChip } from '../components/chip';
import { drawBullets } from '../components/bullets';
import { sanitize, na, isRealSourceFile } from '../validate';

export function renderKeyFindings(doc: jsPDF, data: DashboardData, pageNum: number, analyzedAt: string, revision: string) {
  addPage(doc, pageNum, 'Key findings', analyzedAt, revision);

  const ml = data.ml_results;
  let y = PAGE.MT + 2;

  const findings = (ml?.failure_rankings || [])
    .filter(f => sanitize(f.failure_type) && f.probability != null)
    .slice(0, 3);

  if (!findings.length) {
    drawText(doc, 'No findings are supported by the available evidence.', PAGE.ML, y + 8, T.BODY, C.MUTED, true);
    return;
  }

  findings.forEach((f, i) => {
    const cardH = 48;
    const cardY = y + i * (cardH + 4);
    const sev = sanitize(f.severity);
    const sevColor = severityColor(sev);
    const sevTint = severityTint(sev);

    // Card background
    drawRect(doc, PAGE.ML, cardY, PAGE.CONTENT_W, cardH, C.PALE, C.BORDER);
    drawRect(doc, PAGE.ML, cardY, 3, cardH, sevColor);

    // Finding number + title
    drawText(doc, `Finding ${i + 1}`, PAGE.ML + 6, cardY + 7, T.CAPTION, C.MUTED, true);
    drawText(doc, sanitize(f.failure_type), PAGE.ML + 6, cardY + 13, T.H2, C.NAVY, true, 'left', PAGE.CONTENT_W - 60);

    // Severity chip + probability
    drawChip(doc, PAGE.ML + 6, cardY + 21, sev || 'UNKNOWN', sevColor, sevTint);
    const probStr = f.probability != null ? `${Number(f.probability).toFixed(1)}% predicted probability` : '';
    if (probStr) drawText(doc, probStr, PAGE.ML + 50, cardY + 21, T.SMALL, C.MUTED);

    // Evidence: raw metric values only (never the overall score)
    const evidenceParts: string[] = [];
    if (f.trigger_metric && f.trigger_value != null) {
      evidenceParts.push(`${sanitize(f.trigger_metric)} = ${f.trigger_value}`);
    }
    if (f.evidence && !sanitize(f.evidence).toLowerCase().includes('overall')) {
      evidenceParts.push(sanitize(f.evidence));
    }
    const evidenceStr = evidenceParts.length ? evidenceParts.join('  ·  ') : 'Supported by model ranking; no single metric trigger identified.';
    drawText(doc, `Evidence: ${evidenceStr}`, PAGE.ML + 6, cardY + 28, T.SMALL, C.INK, false, 'left', PAGE.CONTENT_W - 12);

    // Affected files (source files only)
    const affectedFiles = (f.affected_files || []).filter(isRealSourceFile).slice(0, 3);
    const affectedStr = affectedFiles.length
      ? affectedFiles.join(', ')
      : 'Repository-level analysis — no specific file identified.';
    drawText(doc, `Affected: ${affectedStr}`, PAGE.ML + 6, cardY + 35, T.SMALL, C.INK, false, 'left', PAGE.CONTENT_W - 12);

    // Tailored next step (not boilerplate)
    const nextStep = sev === 'CRITICAL' || sev === 'HIGH'
      ? `Assign immediate review of ${sanitize(f.failure_type).toLowerCase()} risk. Confirm evidence against source and schedule remediation.`
      : `Schedule review of ${sanitize(f.failure_type).toLowerCase()} risk at next sprint planning.`;
    drawText(doc, `Next step: ${nextStep}`, PAGE.ML + 6, cardY + 42, T.SMALL, C.BLUE, false, 'left', PAGE.CONTENT_W - 12);
  });
}
