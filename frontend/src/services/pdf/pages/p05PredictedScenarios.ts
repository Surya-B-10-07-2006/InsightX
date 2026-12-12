import type { jsPDF } from 'jspdf';
import type { DashboardData } from '../../../types';
import { C, PAGE, T, severityColor, severityTint } from '../theme';
import { drawRect, drawText, addPage, sectionHeading, callout } from '../layout';
import { drawChip } from '../components/chip';
import { drawTable } from '../components/table';
import { drawBullets } from '../components/bullets';
import { sanitize, na } from '../validate';

export function renderPredictedScenarios(doc: jsPDF, data: DashboardData, pageNum: number, analyzedAt: string, revision: string) {
  addPage(doc, pageNum, 'Predicted failure scenarios', analyzedAt, revision);

  const ml = data.ml_results;
  let y = PAGE.MT + 2;

  // Disclaimer callout
  y = callout(doc, y,
    'These are model predictions, not confirmed incidents. Probabilities indicate relative risk and do not guarantee outcomes.',
    C.AMBER, C.AMBER_TINT);

  y += 2;
  y = sectionHeading(doc, y, 'Scenario ranking');

  const rankings = (ml?.failure_rankings || []).filter(f => f.probability != null);
  const totalProb = rankings.reduce((s, r) => s + (r.probability ?? 0), 0);
  const unallocated = Math.max(0, 100 - totalProb);

  if (!rankings.length) {
    drawText(doc, 'No scenarios are supported by the available evidence.', PAGE.ML, y + 6, T.BODY, C.MUTED, true);
    return;
  }

  y = drawTable(doc, y,
    [
      { header: 'RANK',        width: 20,  align: 'center' },
      { header: 'SCENARIO',    width: 90 },
      { header: 'PROBABILITY', width: 40,  align: 'right' },
      { header: 'SEVERITY',    width: 40,  align: 'center' },
      { header: 'EVIDENCE',    width: 79 },
    ],
    rankings.map(f => [
      String(f.rank ?? ''),
      sanitize(f.failure_type),
      f.probability != null ? `${Number(f.probability).toFixed(1)}%` : 'Not available',
      sanitize(f.severity) || 'Not available',
      f.trigger_metric && f.trigger_value != null
        ? `${sanitize(f.trigger_metric)} = ${f.trigger_value}`
        : sanitize(f.evidence) || 'Model ranking',
    ]),
    PAGE.CONTENT_W,
  );

  // Probability totals
  y += 2;
  drawText(doc, `Probability total: ${totalProb.toFixed(1)}%  ·  Unallocated remainder: ${unallocated.toFixed(1)}%`,
    PAGE.ML, y, T.SMALL, C.MUTED);
  y += 8;

  y = drawBullets(doc, y, [
    'Interpretation: model output indicates relative risk, not a confirmed incident or guaranteed outcome.',
    'Probabilities are not mutually exclusive and may sum to more than 100% when multiple failure modes co-occur.',
  ]);
}
