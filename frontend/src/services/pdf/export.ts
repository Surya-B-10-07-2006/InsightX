import { jsPDF } from 'jspdf';
import type { DashboardData } from '../../types';
import { setTotalPages } from './layout';
import { validateData } from './validate';
import { sanitize } from './validate';

import { renderCover }                from './pages/p01Cover';
import { renderExecutiveOverview }    from './pages/p02ExecutiveOverview';
import { renderScopeContext }         from './pages/p03ScopeContext';
import { renderKeyFindings }          from './pages/p04KeyFindings';
import { renderPredictedScenarios }   from './pages/p05PredictedScenarios';
import { renderRiskDrivers }          from './pages/p06RiskDrivers';
import { renderHotspots }             from './pages/p07Hotspots';
import { renderSecurityDepsLicensing } from './pages/p08SecurityDepsLicensing';
import { renderForecast }             from './pages/p09Forecast';
import { renderActionPlan }           from './pages/p10ActionPlan';
import { renderDecisionSummary }      from './pages/p11DecisionSummary';
import { renderAppendix }             from './pages/pAppendix';

// ── Helpers ───────────────────────────────────────────────────────────────────
function slugify(name: string): string {
  return sanitize(name).replace(/[^a-z0-9]/gi, '_').toLowerCase().replace(/_+/g, '_').replace(/^_|_$/g, '');
}

function resolveAnalyzedAt(data: DashboardData): string {
  const raw = data.analyzed_at;
  if (!raw) return '';
  const d = new Date(raw);
  return isNaN(d.getTime()) ? sanitize(raw) : d.toISOString().slice(0, 10);
}

function resolveRevision(data: DashboardData): string {
  const raw = data as unknown as { revision?: string; commit_sha?: string };
  return sanitize(raw.revision || raw.commit_sha || data.github_summary?.['revision' as keyof typeof data.github_summary] || '');
}

// ── Main export function ──────────────────────────────────────────────────────
export function generatePDFReport(data: DashboardData, savePdf = true): jsPDF {
  // 1. Validate input — collect warnings, never throw
  const warnings = validateData(data);

  // 2. Determine total pages (10 content + 1 appendix if warnings exist)
  const hasAppendix = warnings.length > 0;
  const totalPages = 11 + (hasAppendix ? 1 : 0);
  setTotalPages(totalPages);

  // 3. Shared context
  const analyzedAt = resolveAnalyzedAt(data);
  const revision   = resolveRevision(data);

  // 4. Create document — A4 landscape
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  (doc as unknown as { __ixLog: unknown[] }).__ixLog = [];

  // 5. Render pages
  let p = 1;
  renderCover(doc, data, p++, analyzedAt, revision);
  renderExecutiveOverview(doc, data, p++, analyzedAt, revision);
  renderScopeContext(doc, data, p++, analyzedAt, revision);
  renderKeyFindings(doc, data, p++, analyzedAt, revision);
  renderPredictedScenarios(doc, data, p++, analyzedAt, revision);
  renderRiskDrivers(doc, data, p++, analyzedAt, revision);
  renderHotspots(doc, data, p++, analyzedAt, revision);
  renderSecurityDepsLicensing(doc, data, p++, analyzedAt, revision);
  renderForecast(doc, data, p++, analyzedAt, revision);
  renderActionPlan(doc, data, p++, analyzedAt, revision, warnings);
  renderDecisionSummary(doc, data, p++, analyzedAt, revision);

  if (hasAppendix) {
    renderAppendix(doc, warnings, p++, analyzedAt, revision);
  }

  // 6. Save
  if (savePdf) {
    const slug = slugify(data.project_name || 'insightx') || 'insightx';
    doc.save(`InsightX_Repository_Risk_Assessment_${slug}_${Date.now()}.pdf`);
  }

  return doc;
}
