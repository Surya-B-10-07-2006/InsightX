import type { jsPDF } from 'jspdf';
import type { DashboardData } from '../../../types';
import { C, PAGE, T } from '../theme';
import { drawText, addPage, sectionHeading, callout } from '../layout';
import { drawTable } from '../components/table';
import { drawBullets } from '../components/bullets';
import { sanitize, na, securityStatus } from '../validate';

export function renderSecurityDepsLicensing(doc: jsPDF, data: DashboardData, pageNum: number, analyzedAt: string, revision: string) {
  addPage(doc, pageNum, 'Security, dependencies, and licensing', analyzedAt, revision);

  let y = PAGE.MT + 2;
  const security = securityStatus(data);

  // Security status callout
  const secColor = security.state === 'failed' ? C.RED : security.state === 'completed' ? C.GREEN : C.AMBER;
  const secTint  = security.state === 'failed' ? C.RED_TINT : security.state === 'completed' ? C.GREEN_TINT : C.AMBER_TINT;
  y = callout(doc, y, security.wording, secColor, secTint);

  y += 2;
  y = sectionHeading(doc, y, 'Dependency coverage');

  const reach = data.reachability_analysis;
  y = drawTable(doc, y,
    [
      { header: 'METRIC',  width: 90 },
      { header: 'VALUE',   width: 179 },
    ],
    [
      ['Total dependencies audited',  reach?.total_dependencies_audited != null ? String(reach.total_dependencies_audited) : 'Not available'],
      ['Reachable dependencies',      reach?.reachable_count != null ? String(reach.reachable_count) : 'Not available'],
      ['Ghost (unreachable) packages', reach?.ghost_count != null ? String(reach.ghost_count) : 'Not available'],
      ['Vulnerable reachable',        reach?.vulnerable_reachable_count != null ? String(reach.vulnerable_reachable_count) : 'Not available'],
      ['Reachability health score',   reach?.reachability_health_score != null ? `${Number(reach.reachability_health_score).toFixed(1)} / 100` : 'Not available'],
      ['Attack surface status',       na(reach?.attack_surface_status)],
    ],
    PAGE.CONTENT_W,
  );

  y += 4;
  y = sectionHeading(doc, y, 'License coverage');

  const lic = data.license_report;
  y = drawTable(doc, y,
    [
      { header: 'METRIC',  width: 90 },
      { header: 'VALUE',   width: 179 },
    ],
    [
      ['Packages assessed',       lic?.total_packages != null ? String(lic.total_packages) : 'Not available'],
      ['Critical license alerts', lic?.critical_license_count != null ? String(lic.critical_license_count) : 'Not available'],
      ['Release blocking',        lic?.release_blocking != null ? (lic.release_blocking ? 'YES — release blocked' : 'No') : 'Not available'],
      ['Block reason',            na(lic?.release_block_reason, 'Not applicable')],
    ],
    PAGE.CONTENT_W,
  );

  y += 4;
  y = drawBullets(doc, y, [
    'Security status is based on completed checks only. A "no findings" result does not establish that the repository is free of vulnerabilities.',
    'Ghost packages are declared dependencies with no reachable call path in the analyzed source.',
    'License risk assessment covers SPDX-identified licenses only.',
  ]);
}
