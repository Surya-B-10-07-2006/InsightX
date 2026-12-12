import type { jsPDF } from 'jspdf';
import type { DashboardData } from '../../../types';
import { C, PAGE, T, scoreToBand, bandColor, bandTint } from '../theme';
import { drawRect, drawLine, drawText, addPage, sectionHeading, callout } from '../layout';
import { drawGauge } from '../components/gauge';
import { drawChip } from '../components/chip';
import { drawTable } from '../components/table';
import { sanitize, na } from '../validate';

export function renderExecutiveOverview(doc: jsPDF, data: DashboardData, pageNum: number, analyzedAt: string, revision: string) {
  addPage(doc, pageNum, 'Executive overview', analyzedAt, revision);

  const ml = data.ml_results;
  const gh = data.github_summary;
  const score = ml?.overall_risk_score != null ? Number(ml.overall_risk_score) : null;
  const band = scoreToBand(score);
  const color = bandColor(band);
  const tint = bandTint(band);

  // ── Gauge (right side) ────────────────────────────────────────────────────
  const gaugeCX = PAGE.W - PAGE.ML - 30;
  const gaugeCY = PAGE.MT + 32;
  drawGauge(doc, gaugeCX, gaugeCY, 22, score, band);

  // ── Left content ──────────────────────────────────────────────────────────
  const contentW = PAGE.CONTENT_W - 60;
  let y = PAGE.MT + 2;

  // Repo + band chip
  const repoName = sanitize(gh?.repo || data.project_name) || 'Repository';
  drawText(doc, repoName, PAGE.ML, y + 8, T.H1, C.NAVY, true, 'left', contentW);
  drawChip(doc, PAGE.ML + doc.getTextWidth(repoName) + 4, y + 8, band, color, tint);
  y += 14;

  // Meta
  const repoUrl = gh?.owner && gh?.repo ? `https://github.com/${gh.owner}/${gh.repo}` : '';
  if (repoUrl) { drawText(doc, repoUrl, PAGE.ML, y, T.SMALL, C.BLUE); y += 6; }
  if (analyzedAt) { drawText(doc, `Analysis date: ${analyzedAt}`, PAGE.ML, y, T.SMALL, C.MUTED); y += 5; }
  y += 2;

  // Leading concern
  const leading = sanitize(data.ai_explanations?.executive_summary || ml?.primary_failure_type);
  if (leading) {
    drawText(doc, leading, PAGE.ML, y, T.BODY, C.INK, false, 'left', contentW);
    y += 8;
  }

  // Low coverage callout
  const loc = data.metrics?.lines_of_code;
  if (loc != null && loc < 500) {
    y = callout(doc, y, `Low coverage: only ${loc} LOC analyzed. Findings should be interpreted with caution.`, C.AMBER, C.AMBER_TINT, contentW);
  }

  y += 2;
  y = sectionHeading(doc, y, 'Main Finding  ·  Limitation  ·  Next Step');

  const firstAction = (data.auto_triage_backlog?.[0] as unknown as { remediation?: string })?.remediation;
  const insufficientEvidence = (data as unknown as { is_insufficient_evidence?: boolean }).is_insufficient_evidence;

  y = drawTable(doc, y,
    [
      { header: 'MAIN FINDING',   width: 90 },
      { header: 'MAIN LIMITATION', width: 90 },
      { header: 'NEXT STEP',       width: 89 },
    ],
    [[
      na(ml?.primary_failure_type),
      insufficientEvidence ? 'Prediction evidence is limited by the available repository data.' : 'No material limitation identified in available evidence.',
      na(firstAction, 'Review the leading finding against source evidence.'),
    ]],
    PAGE.CONTENT_W,
  );

  y += 4;
  y = sectionHeading(doc, y, 'Coverage');

  const files = (data as unknown as { metrics?: { file_count?: number } }).metrics?.file_count;
  const deps = data.reachability_analysis?.total_dependencies_audited;
  y = drawTable(doc, y,
    [
      { header: 'LOC ANALYZED',    width: 90, align: 'center' },
      { header: 'FILES',           width: 90, align: 'center' },
      { header: 'DEPENDENCIES',    width: 89, align: 'center' },
    ],
    [[
      loc != null ? `${loc.toLocaleString()}` : 'Not available',
      files != null ? String(files) : 'Not available',
      deps != null ? String(deps) : 'Not available',
    ]],
    PAGE.CONTENT_W,
  );
}
