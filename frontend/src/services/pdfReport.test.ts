import { describe, expect, it } from 'vitest';
import { generatePDFReport } from './pdfReport';
import { sanitizeTemplateText, securityStatus } from './pdfReport';
import { validateData } from './pdf/validate';
import { scoreToBand } from './pdf/theme';
import type { DashboardData } from '../types';

// ── Helpers ───────────────────────────────────────────────────────────────────
function pageCount(doc: ReturnType<typeof generatePDFReport>): number {
  return (doc as unknown as { internal: { getNumberOfPages(): number } }).internal.getNumberOfPages();
}
function textLog(doc: ReturnType<typeof generatePDFReport>): string[] {
  return (doc as unknown as { __ixLog?: Array<{ text: string }> }).__ixLog?.map(e => e.text) ?? [];
}

// ── Minimal valid sample ──────────────────────────────────────────────────────
const BASE: DashboardData = {
  id: 'test-1',
  project_id: 'cloudxlab-ml',
  project_name: 'cloudxlab/ml',
  filename: 'cloudxlab-ml',
  analyzed_at: '2026-11-18T12:00:00Z',
  total_duration_ms: 1200,
  source_type: 'github',
  metrics: { lines_of_code: 1000, cyclomatic_complexity: 8, dependency_coupling: 0.4, defect_density: 0.02, sprint_velocity: 12, churn_rate: 0.1, primary_language: 'Python' },
  hotspots: [
    { file: 'src/train.py',   complexity: 12, risk_score: 75, loc: 400 },
    { file: 'src/infer.ts',   complexity: 8,  risk_score: 60, loc: 200 },
    { file: 'README.md',      complexity: 2,  risk_score: 90, loc: 20  },
  ],
  ml_results: {
    model_source: 'synthetic_benchmark',
    is_experimental: true,
    overall_risk_score: 68,
    risk_level: 'HIGH',
    model_confidence: 82,
    primary_failure_type: 'Architecture Drift',
    failure_rankings: [
      { rank: 1, failure_type: 'Architecture Drift', probability: 55, severity: 'HIGH', evidence: 'coupling = 0.4' },
      { rank: 2, failure_type: 'Security Exposure',  probability: 30, severity: 'MEDIUM' },
    ],
    shap_feature_importance: [
      { feature: 'dependency_coupling', value: 0.7, shap_impact: 0.31,  direction: 'INCREASES_RISK' },
      { feature: 'test_coverage',       value: 0.3, shap_impact: -0.18, direction: 'REDUCES_RISK'   },
    ],
    forecasts: { days: [7,14,21,30], predicted_defects: [2,4,6,8], predicted_delay_days: [1,2,3,4] },
    burnout_analysis: { burnout_risk_score: 40, burnout_level: 'LOW', workload_imbalance_index: 0.2, high_risk_contributors_count: 0 },
  },
  ai_explanations: {
    source: 'groq',
    executive_summary: 'Risk is elevated due to architecture drift.',
    report_sections: [],
    preventive_recommendations: [],
    executive_decisions: { decisions: [], overall_recommendation: 'Review architecture.', source: 'groq', evidence_grounded: true },
  },
  // Minimal stubs for required fields
  quality_fusion: {} as DashboardData['quality_fusion'],
  sast_analysis: { total_findings: 0, critical_count: 0, high_count: 0, medium_count: 0, taint_flows_detected: 0, security_rating: 'A', security_score: 90, findings: [] },
  reachability_analysis: { total_dependencies_audited: 42, reachable_count: 30, ghost_count: 12, reachable_percentage: 71, ghost_percentage: 29, vulnerable_reachable_count: 1, reachability_health_score: 85, attack_surface_status: 'MODERATE', reachable_packages: [], ghost_packages: [] },
  architecture_risk: { architecture_risk_index: 55, architecture_health_grade: 'B', modularity_q_score: 0.6, graph_density: 0.3, total_nodes: 10, total_edges: 15, circular_cycles_count: 1, circular_cycles: [], god_modules_count: 1, god_modules: [], zone_of_pain_modules_count: 2, zone_of_uselessness_modules_count: 1, module_metrics_sample: [] },
  polyglot_mesh: { total_loc: 1000, language_distribution: [], primary_language: 'Python', average_complexity: 8, average_maintainability: 70, total_defect_markers: 5, polyglot_languages_count: 2 },
  provenance_gate: {} as DashboardData['provenance_gate'],
  ai_debt_ledger: {} as DashboardData['ai_debt_ledger'],
  team_governance: {} as DashboardData['team_governance'],
  policy_catalog: {} as DashboardData['policy_catalog'],
  auto_triage_backlog: [],
  verified_fix_prs: [],
  portfolio_health: {} as DashboardData['portfolio_health'],
  network_graph: {} as DashboardData['network_graph'],
  similarity: { similar_projects: [] },
  time_machine: {} as DashboardData['time_machine'],
  intervention_roi: { interventions: [], aggregated_impact: { total_risk_reduction_pct: 0, total_delay_days_saved: 0, total_estimated_savings_usd: null, estimated_roi_multiplier: '1x' } },
};

// ── Page count ────────────────────────────────────────────────────────────────
describe('Page structure', () => {
  it('generates 11 pages when no warnings', () => {
    const doc = generatePDFReport(BASE, false);
    expect(pageCount(doc)).toBe(11);
  });

  it('generates 12 pages when warnings exist (appendix)', () => {
    const withBandMismatch = { ...BASE, ml_results: { ...BASE.ml_results, risk_level: 'LOW' as const } };
    const doc = generatePDFReport(withBandMismatch, false);
    expect(pageCount(doc)).toBe(12);
  });
});

// ── Text layer ────────────────────────────────────────────────────────────────
describe('Text layer integrity', () => {
  it('contains no unfilled template placeholders', () => {
    const doc = generatePDFReport(BASE, false);
    const joined = textLog(doc).join(' ');
    expect(joined).not.toMatch(/\{\{|\}\}/);
  });

  it('contains no raw double-quote characters', () => {
    const doc = generatePDFReport(BASE, false);
    const joined = textLog(doc).join(' ');
    expect(joined).not.toContain('"');
  });

  it('contains no unicode ellipsis character', () => {
    const doc = generatePDFReport(BASE, false);
    const joined = textLog(doc).join(' ');
    expect(joined).not.toContain('\u2026');
  });

  it('never renders "safe to deploy" without release criteria', () => {
    const withSafe = {
      ...BASE,
      ai_explanations: { ...BASE.ai_explanations, executive_summary: 'This project is safe to deploy.' },
    };
    // Should not throw — produces a warning instead
    expect(() => generatePDFReport(withSafe, false)).not.toThrow();
    const warnings = validateData(withSafe);
    expect(warnings.some(w => w.code === 'SAFE_DEPLOY_NO_CRITERIA')).toBe(true);
  });
});

// ── Band consistency ──────────────────────────────────────────────────────────
describe('Band consistency', () => {
  it('scoreToBand is the single source of truth', () => {
    expect(scoreToBand(80)).toBe('CRITICAL');
    expect(scoreToBand(60)).toBe('HIGH');
    expect(scoreToBand(40)).toBe('MEDIUM');
    expect(scoreToBand(10)).toBe('LOW');
    expect(scoreToBand(null)).toBe('UNKNOWN');
  });

  it('detects band mismatch between score and risk_level', () => {
    const data = { ...BASE, ml_results: { ...BASE.ml_results, overall_risk_score: 68, risk_level: 'LOW' as const } };
    const warnings = validateData(data);
    expect(warnings.some(w => w.code === 'BAND_MISMATCH')).toBe(true);
  });
});

// ── Coverage warnings ─────────────────────────────────────────────────────────
describe('Coverage warnings', () => {
  it('flags zero LOC', () => {
    const data = { ...BASE, metrics: { ...BASE.metrics, lines_of_code: 0 } };
    const warnings = validateData(data);
    expect(warnings.some(w => w.code === 'ZERO_LOC')).toBe(true);
  });

  it('flags low coverage under 500 LOC', () => {
    const data = { ...BASE, metrics: { ...BASE.metrics, lines_of_code: 200 } };
    const warnings = validateData(data);
    expect(warnings.some(w => w.code === 'LOW_COVERAGE')).toBe(true);
  });

  it('does not flag normal coverage', () => {
    const warnings = validateData(BASE);
    expect(warnings.some(w => w.code === 'LOW_COVERAGE')).toBe(false);
  });
});

// ── Hotspot filtering ─────────────────────────────────────────────────────────
describe('Hotspot filtering', () => {
  it('excludes markdown files from source hotspots', () => {
    const doc = generatePDFReport(BASE, false);
    const joined = textLog(doc).join(' ');
    // README.md should not appear as a hotspot entry
    expect(joined).not.toMatch(/README\.md.*risk/i);
  });

  it('renders without error for 1-file repo', () => {
    const data = { ...BASE, hotspots: [{ file: 'main.py', complexity: 5, risk_score: 30 }] };
    expect(() => generatePDFReport(data, false)).not.toThrow();
  });

  it('renders without error for 500-file repo', () => {
    const hotspots = Array.from({ length: 500 }, (_, i) => ({ file: `src/module${i}.py`, complexity: i % 20, risk_score: i % 100 }));
    const data = { ...BASE, hotspots };
    expect(() => generatePDFReport(data, false)).not.toThrow();
  });
});

// ── Empty SHAP groups ─────────────────────────────────────────────────────────
describe('Empty SHAP groups', () => {
  it('renders without error when all SHAP drivers increase risk (no reducing group)', () => {
    const data = { ...BASE, ml_results: { ...BASE.ml_results, shap_feature_importance: [
      { feature: 'coupling', value: 0.5, shap_impact: 0.4, direction: 'INCREASES_RISK' as const },
    ]}};
    expect(() => generatePDFReport(data, false)).not.toThrow();
  });

  it('renders without error when SHAP list is empty', () => {
    const data = { ...BASE, ml_results: { ...BASE.ml_results, shap_feature_importance: [] } };
    expect(() => generatePDFReport(data, false)).not.toThrow();
  });
});

// ── Zero findings ─────────────────────────────────────────────────────────────
describe('Zero findings', () => {
  it('renders without error when failure_rankings is empty', () => {
    const data = { ...BASE, ml_results: { ...BASE.ml_results, failure_rankings: [] } };
    expect(() => generatePDFReport(data, false)).not.toThrow();
  });
});

// ── Missing optional fields ───────────────────────────────────────────────────
describe('Missing optional fields', () => {
  it('renders without error when github_summary is absent', () => {
    const data = { ...BASE, github_summary: undefined };
    expect(() => generatePDFReport(data, false)).not.toThrow();
  });

  it('renders without error when forecasts are absent', () => {
    const data = { ...BASE, ml_results: { ...BASE.ml_results, forecasts: { days: [], predicted_defects: [], predicted_delay_days: [] } } };
    expect(() => generatePDFReport(data, false)).not.toThrow();
  });

  it('renders without error when executive_decisions is absent', () => {
    const data = { ...BASE, ai_explanations: { ...BASE.ai_explanations, executive_decisions: undefined } };
    expect(() => generatePDFReport(data, false)).not.toThrow();
  });
});

// ── Probability overflow ──────────────────────────────────────────────────────
describe('Probability overflow', () => {
  it('flags probabilities summing over 100%', () => {
    const data = { ...BASE, ml_results: { ...BASE.ml_results, failure_rankings: [
      { rank: 1, failure_type: 'A', probability: 80, severity: 'HIGH' as const },
      { rank: 2, failure_type: 'B', probability: 70, severity: 'MEDIUM' as const },
    ]}};
    const warnings = validateData(data);
    expect(warnings.some(w => w.code === 'PROB_OVERFLOW')).toBe(true);
  });
});

// ── Impossible targets ────────────────────────────────────────────────────────
describe('Impossible targets', () => {
  it('flags complexity-below-1 targets', () => {
    const data = { ...BASE, ai_explanations: { ...BASE.ai_explanations, executive_decisions: {
      decisions: [{
        rank: 1, decision: 'Reduce complexity', why: 'high', evidence: { primary_metric: 'complexity', primary_value: 12 },
        affected_files: [], expected_risk_reduction_pct: 20, estimated_effort: 'HIGH' as const,
        effort_days: 5, days_saved: 2, owner: 'team', urgency: 'HIGH' as const,
        confidence_pct: 80, measurable_target: 'Reduce complexity to 0 per file', source: 'analysis',
      }],
      overall_recommendation: 'Fix it', source: 'groq', evidence_grounded: true,
    }}};
    const warnings = validateData(data);
    expect(warnings.some(w => w.code === 'IMPOSSIBLE_TARGET')).toBe(true);
  });
});

// ── Security status wording ───────────────────────────────────────────────────
describe('Security status wording', () => {
  it('completed with no findings', () => {
    const d = { sast_analysis: { status: 'COMPLETED', findings: [] } } as unknown as DashboardData;
    expect(securityStatus(d).wording).toBe(
      'No findings were detected within the completed checks. This does not establish that the repository is free of vulnerabilities.'
    );
  });

  it('not performed', () => {
    const d = {} as DashboardData;
    expect(securityStatus(d).wording).toBe('Security scanning was not performed. Security status is not assessed.');
  });

  it('failed', () => {
    const d = { sast_analysis: { status: 'FAILED', findings: [] } } as unknown as DashboardData;
    expect(securityStatus(d).wording).toBe('Security scanning did not complete. No security conclusion is available.');
  });
});

// ── Cumulative forecast label ─────────────────────────────────────────────────
describe('Forecast labels', () => {
  it('does not describe cumulative checkpoints as summed or combined totals', () => {
    const data = { ...BASE, ml_results: { ...BASE.ml_results, forecasts: {
      days: [7,14], predicted_defects: [2,5], predicted_delay_days: [1,2],
      quantity_type: 'cumulative',
    } as DashboardData['ml_results']['forecasts'] & { quantity_type: string } }};
    const doc = generatePDFReport(data, false);
    const joined = textLog(doc).join(' ').toLowerCase();
    expect(joined).not.toMatch(/summed total/);
    expect(joined).not.toMatch(/checkpoints.*combined.*total/);
  });
});

// ── sanitizeTemplateText ──────────────────────────────────────────────────────
describe('sanitizeTemplateText', () => {
  it('strips double quotes', () => expect(sanitizeTemplateText('A "quoted" value')).toBe('A quoted value'));
  it('replaces unicode ellipsis with ...', () => expect(sanitizeTemplateText('text\u2026')).toBe('text...'));
  it('strips template placeholders', () => expect(sanitizeTemplateText('{{value}}')).toBe(''));
});
