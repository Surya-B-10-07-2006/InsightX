import type { jsPDF } from 'jspdf';
import type { DashboardData } from '../../../types';
import { C, PAGE, T } from '../theme';
import { drawText, addPage, sectionHeading } from '../layout';
import { drawForecastChart } from '../components/forecastChart';
import { drawTable } from '../components/table';
import { drawBullets } from '../components/bullets';
import { sanitize } from '../validate';

export function renderForecast(doc: jsPDF, data: DashboardData, pageNum: number, analyzedAt: string, revision: string) {
  addPage(doc, pageNum, 'Forecast', analyzedAt, revision);

  const fc = data.ml_results?.forecasts;
  let y = PAGE.MT + 2;

  // Unit / cumulative label
  const qType = (fc as unknown as { quantity_type?: string })?.quantity_type;
  const unitLabel = qType === 'cumulative'
    ? 'Values are cumulative defects (running total, not per-period increments).'
    : qType === 'backlog'
      ? 'Values represent the defect backlog at each checkpoint.'
      : 'Values represent expected defects per forecast period.';

  drawText(doc, unitLabel, PAGE.ML, y + 5, T.BODY, C.INK, true, 'left', PAGE.CONTENT_W);
  y += 12;

  if (!fc?.days?.length) {
    drawText(doc, 'No forecast data is available for this analysis.', PAGE.ML, y + 6, T.BODY, C.MUTED, true);
    return;
  }

  const points = fc.days.map((d, i) => ({
    day: d,
    value: fc.predicted_defects?.[i] ?? 0,
  }));

  // Chart
  y = sectionHeading(doc, y, 'Defect forecast chart');
  y = drawForecastChart(doc, PAGE.ML, y, PAGE.CONTENT_W, 55, points, unitLabel);

  y += 4;
  y = sectionHeading(doc, y, 'Checkpoint table');

  y = drawTable(doc, y,
    [
      { header: 'CHECKPOINT',     width: 60,  align: 'center' },
      { header: 'FORECAST VALUE', width: 60,  align: 'right' },
      { header: 'DELAY (DAYS)',   width: 60,  align: 'right' },
      { header: 'UNIT',           width: 89 },
    ],
    fc.days.map((d, i) => [
      `Day ${d}`,
      fc.predicted_defects?.[i] != null ? Number(fc.predicted_defects[i]).toFixed(1) : 'Not available',
      fc.predicted_delay_days?.[i] != null ? Number(fc.predicted_delay_days[i]).toFixed(1) : 'Not available',
      qType === 'cumulative' ? 'Cumulative' : qType === 'backlog' ? 'Backlog' : 'Per period',
    ]),
    PAGE.CONTENT_W,
  );

  y += 4;
  y = drawBullets(doc, y, [
    'Assumptions: historical and repository conditions remain comparable to the training period.',
    'Uncertainty: forecasts are model estimates. Reassess as new evidence becomes available.',
    'Cumulative checkpoints are independent readings, not combined across periods.',
    'Delay projections are indicative and should be validated against the project schedule.',
  ]);
}
