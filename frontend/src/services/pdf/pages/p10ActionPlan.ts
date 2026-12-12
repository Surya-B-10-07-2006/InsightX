import type { jsPDF } from 'jspdf';
import type { DashboardData, ExecutiveDecision } from '../../../types';
import { C, PAGE, T, severityColor, severityTint } from '../theme';
import { drawRect, drawLine, drawText, addPage, sectionHeading, callout } from '../layout';
import { drawChip } from '../components/chip';
import { drawTable } from '../components/table';
import { drawBullets } from '../components/bullets';
import { sanitize, na } from '../validate';
import type { ValidationWarning } from '../validate';

function isImpossibleTarget(target: string): boolean {
  const t = target.toLowerCase();
  return (
    /complexity.*below\s*[01]\b/.test(t) ||
    /complexity.*to\s*0\b/.test(t) ||
    /complexity.*=\s*0/.test(t) ||
    /reduce.*to\s*0\s*(per file)?/.test(t)
  );
}

export function renderActionPlan(
  doc: jsPDF,
  data: DashboardData,
  pageNum: number,
  analyzedAt: string,
  revision: string,
  warnings: ValidationWarning[],
) {
  addPage(doc, pageNum, 'Action plan', analyzedAt, revision);

  const decisions = (data.ai_explanations?.executive_decisions?.decisions || []) as ExecutiveDecision[];
  let y = PAGE.MT + 2;

  const valid = decisions.filter(d => {
    const e = d.evidence || {} as ExecutiveDecision['evidence'];
    return sanitize(d.decision) && sanitize(e.primary_metric) && e.primary_value != null && sanitize(d.measurable_target);
  }).slice(0, 3);

  if (!valid.length) {
    drawText(doc, 'No fully specified action is supported by the available evidence.', PAGE.ML, y + 8, T.BODY, C.MUTED, true);
    return;
  }

  valid.forEach((d, i) => {
    const e = d.evidence || {} as ExecutiveDecision['evidence'];
    const cardH = 52;
    const cardY = y + i * (cardH + 5);

    if (cardY + cardH > PAGE.FOOTER_Y - 4) return; // overflow guard

    const urgColor = severityColor(d.urgency || '');
    const urgTint  = severityTint(d.urgency || '');

    // Card
    drawRect(doc, PAGE.ML, cardY, PAGE.CONTENT_W, cardH, C.PALE, C.BORDER);
    drawRect(doc, PAGE.ML, cardY, 3, cardH, urgColor);

    // Title row
    drawText(doc, `Action ${i + 1}`, PAGE.ML + 6, cardY + 7, T.CAPTION, C.MUTED, true);
    drawText(doc, sanitize(d.decision), PAGE.ML + 6, cardY + 13, T.H2, C.NAVY, true, 'left', PAGE.CONTENT_W - 80);
    drawChip(doc, PAGE.W - PAGE.ML - 40, cardY + 9, sanitize(d.urgency) || 'UNKNOWN', urgColor, urgTint);

    // Evidence row
    const baseline = e.primary_value != null ? `${sanitize(e.primary_metric)}: ${e.primary_value}` : 'Not available';
    drawText(doc, `Baseline: ${baseline}`, PAGE.ML + 6, cardY + 21, T.SMALL, C.INK, false, 'left', PAGE.CONTENT_W / 2);

    // Target — flag impossible targets
    const targetRaw = sanitize(d.measurable_target);
    const impossible = isImpossibleTarget(targetRaw);
    const targetDisplay = impossible ? `${targetRaw}  ⚠ Flagged for review (physically impossible target)` : targetRaw;
    const targetColor = impossible ? C.RED : C.INK;
    drawText(doc, `Target: ${targetDisplay}`, PAGE.ML + 6, cardY + 28, T.SMALL, targetColor, impossible, 'left', PAGE.CONTENT_W - 12);

    // Owner + effort
    drawText(doc, `Owner: ${na(d.owner, 'Unassigned')}`, PAGE.ML + 6, cardY + 35, T.SMALL, C.INK);
    const effort = d.effort_days != null ? `${d.effort_days} days (${sanitize(d.estimated_effort)})` : na(d.estimated_effort);
    drawText(doc, `Effort: ${effort}`, PAGE.ML + 80, cardY + 35, T.SMALL, C.INK);

    // Completion evidence — use d.source (the evidence source field), NOT model name
    const completionEvidence = sanitize(d.source) || 'Documented review record and remediating change confirmed';
    drawText(doc, `Completion evidence: ${completionEvidence}`, PAGE.ML + 6, cardY + 42, T.SMALL, C.MUTED, false, 'left', PAGE.CONTENT_W - 12);

    // Risk reduction
    if (d.expected_risk_reduction_pct != null) {
      drawText(doc, `Expected risk reduction: ${d.expected_risk_reduction_pct}%`, PAGE.ML + 6, cardY + 49, T.CAPTION, C.GREEN, true);
    }
  });
}
