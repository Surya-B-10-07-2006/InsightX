import type { jsPDF } from 'jspdf';
import type { DashboardData } from '../../../types';
import { PAGE } from '../theme';
import { addPage, sectionHeading } from '../layout';
import { drawTable } from '../components/table';
import { sanitize, na, inferLanguages } from '../validate';

export function renderScopeContext(doc: jsPDF, data: DashboardData, pageNum: number, analyzedAt: string, revision: string) {
  addPage(doc, pageNum, 'Scope and context', analyzedAt, revision);

  const gh = data.github_summary;
  const ml = data.ml_results;
  let y = PAGE.MT + 2;

  y = sectionHeading(doc, y, 'Repository scope');

  // Infer languages from hotspot file extensions
  const inferred = inferLanguages(data.hotspots || []);
  const primaryLang = sanitize(data.metrics?.primary_language || data.polyglot_mesh?.primary_language || gh?.language);
  const langStr = primaryLang
    ? primaryLang + (inferred.length ? ` (inferred from files: ${inferred.join(', ')})` : '')
    : inferred.length
      ? `${inferred.join(', ')} (inferred from file extensions)`
      : 'Not available';

  const components = sanitize(data.polyglot_mesh?.primary_language || gh?.language);
  const loc = data.metrics?.lines_of_code;
  const files = (data as unknown as { metrics?: { file_count?: number } }).metrics?.file_count;
  const deps = data.reachability_analysis?.total_dependencies_audited;

  // Repository purpose: avoid tautological text
  const purposeRaw = sanitize(gh?.repo);
  const purpose = purposeRaw ? `${purposeRaw} repository` : 'Not provided';

  y = drawTable(doc, y,
    [
      { header: 'FIELD',           width: 70 },
      { header: 'VALUE',           width: 199 },
    ],
    [
      ['Repository purpose',    purpose],
      ['Components',            na(components)],
      ['Languages',             langStr],
      ['File count',            files != null ? String(files) : 'Not available'],
      ['Lines of code (LOC)',   loc != null ? `${loc.toLocaleString()} (source lines; blank lines excluded where parser support exists)` : 'Not available'],
      ['Dependency coverage',   deps != null ? `${deps} declared dependencies assessed` : 'Not available'],
      ['Source assessed',       sanitize(data.source_type) ? 'Repository source and available metadata' : 'Repository source'],
      ['Not assessed',          (data as unknown as { is_insufficient_evidence?: boolean }).is_insufficient_evidence
        ? 'Areas unsupported by available evidence; external systems and unpublished context'
        : 'External systems and unpublished context'],
    ],
    PAGE.CONTENT_W,
  );

  y += 6;
  y = sectionHeading(doc, y, 'Analysis parameters');

  y = drawTable(doc, y,
    [
      { header: 'PARAMETER',  width: 70 },
      { header: 'VALUE',      width: 199 },
    ],
    [
      ['Analysis date',       na(analyzedAt)],
      ['Revision',            na(revision)],
      ['Model confidence',    ml?.model_confidence != null ? `${Number(ml.model_confidence).toFixed(1)}%` : 'Not available'],
      ['Primary failure type', na(ml?.primary_failure_type)],
    ],
    PAGE.CONTENT_W,
  );
}
