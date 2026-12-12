import type { jsPDF } from 'jspdf';
import type { DashboardData } from '../../../types';
import { C, PAGE, T } from '../theme';
import { drawText, addPage, sectionHeading, callout } from '../layout';
import { drawTable } from '../components/table';
import { drawBullets } from '../components/bullets';
import { sanitize, isRealSourceFile } from '../validate';

const GENERATED_PATTERNS = /\.(pb\.go|generated\.|g\.dart|freezed\.|g\.ts)$/i;

function classifyFile(path: string): 'source' | 'generated' | 'non-source' {
  if (!isRealSourceFile(path)) return 'non-source';
  if (GENERATED_PATTERNS.test(path)) return 'generated';
  return 'source';
}

export function renderHotspots(doc: jsPDF, data: DashboardData, pageNum: number, analyzedAt: string, revision: string) {
  addPage(doc, pageNum, 'Hotspots', analyzedAt, revision);

  const loc = data.metrics?.lines_of_code;
  let y = PAGE.MT + 2;

  // Small codebase note
  if (loc != null && loc < 500) {
    y = callout(doc, y,
      `Codebase is small (${loc} LOC). Hotspot ranking may not be meaningful; all files are shown for completeness.`,
      C.AMBER, C.AMBER_TINT);
  }

  y = sectionHeading(doc, y, 'Source file hotspots');

  const allHotspots = data.hotspots || [];
  const classified = allHotspots.map(h => ({ ...h, kind: classifyFile(sanitize(h.file)) }));
  const sourceHotspots = classified.filter(h => h.kind === 'source').slice(0, 8);
  const generatedHotspots = classified.filter(h => h.kind === 'generated').slice(0, 3);

  if (!sourceHotspots.length) {
    drawText(doc, 'No source-file hotspots were identified in the analyzed codebase.', PAGE.ML, y + 6, T.BODY, C.MUTED, true);
    y += 14;
  } else {
    y = drawTable(doc, y,
      [
        { header: 'FILE',        width: 130 },
        { header: 'RISK SCORE',  width: 40, align: 'right' },
        { header: 'COMPLEXITY',  width: 40, align: 'right' },
        { header: 'LOC',         width: 30, align: 'right' },
        { header: 'NOTE',        width: 29 },
      ],
      sourceHotspots.map(h => [
        sanitize(h.file),
        h.risk_score != null ? Number(h.risk_score).toFixed(1) : 'Not available',
        h.complexity != null ? Number(h.complexity).toFixed(1) : 'Not available',
        h.loc != null ? String(h.loc) : '',
        '',
      ]),
      PAGE.CONTENT_W,
    );
  }

  if (generatedHotspots.length) {
    y += 2;
    y = sectionHeading(doc, y, 'Generated / boilerplate files (excluded from ranking)');
    y = drawTable(doc, y,
      [
        { header: 'FILE',   width: 160 },
        { header: 'REASON', width: 109 },
      ],
      generatedHotspots.map(h => [sanitize(h.file), 'Identified as generated or boilerplate; excluded from hotspot ranking.']),
      PAGE.CONTENT_W,
    );
  }

  y += 4;
  y = drawBullets(doc, y, [
    'Risk score and complexity are measured values from static analysis.',
    'Files in dist/, build/, node_modules/, and vendor/ are excluded.',
    'Review focus: implementation logic, dependency surface, and test coverage for each listed file.',
  ]);
}
