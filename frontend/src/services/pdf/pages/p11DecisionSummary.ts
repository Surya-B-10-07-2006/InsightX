import type { jsPDF } from 'jspdf';
import type { DashboardData } from '../../../types';
import { C, PAGE, T } from '../theme';
import { drawText, addPage, sectionHeading } from '../layout';
import { drawTable } from '../components/table';
import { sanitize, naRecord } from '../validate';

export function renderDecisionSummary(doc: jsPDF, data: DashboardData, pageNum: number, analyzedAt: string, revision: string) {
  addPage(doc, pageNum, 'Decision summary and reliability', analyzedAt, revision);

  const ml = data.ml_results;
  const score = ml?.overall_risk_score != null ? Number(ml.overall_risk_score) : null;
  const raw = data as unknown as {
    tool_versions?: string;
    evaluation_basis?: string;
    reassessment_conditions?: string;
    next_review?: string;
    revision?: string;
    commit_sha?: string;
  };

  let y = PAGE.MT + 2;
  y = sectionHeading(doc, y, 'Decision summary');

  const recommendedDecision = score !== null && score >= 50
    ? 'Proceed only with documented review and approved release criteria.'
    : 'Review the available evidence and associated release criteria.';

  y = drawTable(doc, y,
    [
      { header: 'ITEM',                    width: 80 },
      { header: 'DECISION-RELEVANT VALUE', width: 189 },
    ],
    [
      ['Recommended decision',      recommendedDecision],
      ['Overall recommendation',    naRecord(data.ai_explanations?.executive_decisions?.overall_recommendation)],
      ['Revision',                  naRecord(raw.revision || raw.commit_sha || data.github_summary?.['revision' as keyof typeof data.github_summary])],
      ['Tool versions',             naRecord(raw.tool_versions)],
      ['Model version',             naRecord((ml as unknown as { model_version?: string })?.model_version)],
      ['Evaluation basis',          naRecord(raw.evaluation_basis, 'Available repository evidence and the existing analysis pipeline')],
      ['Limitations',               naRecord(data.insufficient_reason, 'Model predictions are probabilistic and require validation against project context.')],
      ['Reassessment conditions',   naRecord(raw.reassessment_conditions, 'Reassess after material source, dependency, or security changes.')],
      ['Next review',               naRecord(raw.next_review, 'Schedule review at the next release or reassessment cycle.')],
    ],
    PAGE.CONTENT_W,
  );

  // Missing-data note goes in the footer area of THIS page only (not the header)
  // It is rendered as a small caption below the footer rule, overwriting the default center footer slot.
  drawText(doc,
    'Missing data: fields marked "Not recorded" were not present in the analyzed evidence.',
    PAGE.W / 2, PAGE.FOOTER_Y + 5, T.CAPTION, C.MUTED, false, 'center');
}
