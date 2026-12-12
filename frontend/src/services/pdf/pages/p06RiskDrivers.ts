import type { jsPDF } from 'jspdf';
import type { DashboardData } from '../../../types';
import { C, PAGE, T } from '../theme';
import { drawText, addPage, sectionHeading } from '../layout';
import { drawBarChart } from '../components/barChart';
import { drawBullets } from '../components/bullets';
import { sanitize } from '../validate';

export function renderRiskDrivers(doc: jsPDF, data: DashboardData, pageNum: number, analyzedAt: string, revision: string) {
  addPage(doc, pageNum, 'Risk drivers', analyzedAt, revision);

  const ml = data.ml_results;
  let y = PAGE.MT + 2;

  const increasing = (ml?.shap_feature_importance || []).filter(s => s.direction === 'INCREASES_RISK');
  const reducing   = (ml?.shap_feature_importance || []).filter(s => s.direction === 'REDUCES_RISK');

  const halfW = (PAGE.CONTENT_W - 8) / 2;

  y = sectionHeading(doc, y, 'SHAP feature contributions');

  // Both groups side by side
  const leftY  = drawBarChart(doc, PAGE.ML,              y, halfW, 70,
    increasing.map(s => ({ label: sanitize(s.feature), value: s.shap_impact })),
    'Increases risk');

  const rightY = drawBarChart(doc, PAGE.ML + halfW + 8,  y, halfW, 70,
    reducing.map(s => ({ label: sanitize(s.feature), value: s.shap_impact })),
    'Reduces risk');

  y = Math.max(leftY, rightY) + 4;

  y = drawBullets(doc, y, [
    'Metric definition: signed SHAP contribution. Positive values increase modeled risk; negative values reduce it.',
    'Association, not causation: contributions explain this model output and do not establish causal relationships.',
    'Contributions are relative to the model\'s training distribution and should be validated against project context.',
  ]);
}
