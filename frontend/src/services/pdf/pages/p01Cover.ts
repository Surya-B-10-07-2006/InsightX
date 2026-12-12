import type { jsPDF } from 'jspdf';
import type { DashboardData } from '../../../types';
import { C, PAGE, T, scoreToBand, bandColor, bandTint } from '../theme';
import { drawRect, drawLine, drawText, addPage, callout } from '../layout';
import { drawGauge } from '../components/gauge';
import { drawChip } from '../components/chip';
import { sanitize, na } from '../validate';

export function renderCover(doc: jsPDF, data: DashboardData, pageNum: number, analyzedAt: string, revision: string) {
  addPage(doc, pageNum, 'Cover', analyzedAt, revision);

  const ml = data.ml_results;
  const gh = data.github_summary;
  const score = ml?.overall_risk_score != null ? Number(ml.overall_risk_score) : null;
  const band = scoreToBand(score);
  const color = bandColor(band);
  const tint = bandTint(band);

  // ── Left column: identity ─────────────────────────────────────────────────
  const repoName = sanitize(gh?.repo || data.project_name) || 'Repository Risk Assessment';
  const repoUrl = gh?.owner && gh?.repo ? `https://github.com/${gh.owner}/${gh.repo}` : '';

  drawText(doc, 'REPOSITORY RISK ASSESSMENT', PAGE.ML, PAGE.MT + 4, T.CAPTION, C.MUTED, true);
  drawText(doc, repoName, PAGE.ML, PAGE.MT + 14, T.DISPLAY, C.NAVY, true, 'left', 160);
  if (repoUrl) drawText(doc, repoUrl, PAGE.ML, PAGE.MT + 22, T.SMALL, C.BLUE);

  drawLine(doc, PAGE.ML, PAGE.MT + 26, PAGE.ML + 160, PAGE.MT + 26, C.BORDER, 0.2);

  // Meta row
  const metaY = PAGE.MT + 32;
  const metaItems = [
    analyzedAt ? `Analysis date: ${analyzedAt}` : '',
    revision ? `Revision: ${revision}` : '',
    gh?.language ? `Primary language: ${gh.language}` : '',
  ].filter(Boolean);
  metaItems.forEach((m, i) => drawText(doc, m, PAGE.ML, metaY + i * 7, T.SMALL, C.MUTED));

  // Leading concern
  const leadY = metaY + metaItems.length * 7 + 6;
  const leading = sanitize(data.ai_explanations?.executive_summary || ml?.primary_failure_type);
  if (leading) {
    drawText(doc, 'LEADING CONCERN', PAGE.ML, leadY, T.CAPTION, C.MUTED, true);
    drawText(doc, leading, PAGE.ML, leadY + 6, T.BODY, C.INK, false, 'left', 160);
  }

  // Coverage strip
  const covY = PAGE.FOOTER_Y - 28;
  drawRect(doc, PAGE.ML, covY, PAGE.CONTENT_W, 20, C.PALE);
  drawLine(doc, PAGE.ML, covY, PAGE.ML + PAGE.CONTENT_W, covY, C.BORDER, 0.15);
  const loc = data.metrics?.lines_of_code;
  const files = (data as unknown as { metrics?: { file_count?: number } }).metrics?.file_count;
  const deps = data.reachability_analysis?.total_dependencies_audited;
  const covItems = [
    loc != null ? `${loc.toLocaleString()} LOC analyzed` : 'LOC: Not available',
    files != null ? `${files} files` : '',
    deps != null ? `${deps} dependencies` : '',
  ].filter(Boolean);
  covItems.forEach((c, i) => drawText(doc, c, PAGE.ML + 6 + i * 90, covY + 12, T.SMALL, C.INK, false));

  // Low coverage callout
  if (loc != null && loc < 500) {
    callout(doc, covY - 14, `Low coverage: only ${loc} LOC analyzed. Findings should be interpreted with caution.`, C.AMBER, C.AMBER_TINT, PAGE.CONTENT_W);
  }

  // ── Right column: gauge ───────────────────────────────────────────────────
  const gaugeCX = PAGE.W - PAGE.ML - 38;
  const gaugeCY = PAGE.MT + 50;
  const gaugeR = 28;

  drawText(doc, 'RISK SCORE', gaugeCX, PAGE.MT + 10, T.CAPTION, C.MUTED, true, 'center');
  drawGauge(doc, gaugeCX, gaugeCY, gaugeR, score, band);

  // Confidence
  const conf = ml?.model_confidence;
  if (conf != null) {
    drawText(doc, `Model confidence: ${Number(conf).toFixed(1)}%`, gaugeCX, gaugeCY + gaugeR + 14, T.CAPTION, C.MUTED, false, 'center');
  }
}
