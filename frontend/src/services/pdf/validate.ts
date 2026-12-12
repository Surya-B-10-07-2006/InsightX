import type { DashboardData } from '../../types';
import { scoreToBand } from './theme';

export interface ValidationWarning {
  code: string;
  message: string;
  severity: 'INFO' | 'WARN' | 'ERROR';
}

export type SecurityScanState = 'completed' | 'not_performed' | 'failed';

export interface SecurityStatus {
  state: SecurityScanState;
  wording: string;
}

// ── Text sanitisation ─────────────────────────────────────────────────────────
export function sanitize(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/["\u201c\u201d]/g, '')
    .replace(/\u2026/g, '...')
    .replace(/\{\{[\s\S]*?\}\}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function na(value: unknown, fallback = 'Not available'): string {
  const s = sanitize(value);
  return s || fallback;
}

export function naRecord(value: unknown, fallback = 'Not recorded'): string {
  const s = sanitize(value);
  return s || fallback;
}

// ── Source-file filter ────────────────────────────────────────────────────────
const SOURCE_EXT = new Set([
  '.py','.pyi','.js','.jsx','.ts','.tsx','.java','.go','.rs',
  '.cpp','.cc','.cxx','.c','.h','.hpp','.cs','.rb','.php',
  '.swift','.kt','.kts','.scala','.sql','.sh','.bash','.vue','.svelte',
  '.dart','.m','.mm','.r','.lua',
]);
const SKIP_DIRS = /\/(dist|build|coverage|generated|debug|node_modules|vendor|target|__pycache__)\//;
const SKIP_SUFFIXES = /\.(min|debug|generated|test|spec)\./;

export function isRealSourceFile(path: string): boolean {
  const p = sanitize(path).replace(/\\/g, '/').toLowerCase();
  if (!p) return false;
  if (SKIP_DIRS.test('/' + p + '/')) return false;
  const base = p.split('/').pop() || '';
  if (SKIP_SUFFIXES.test(base)) return false;
  const dot = p.lastIndexOf('.');
  return dot >= 0 && SOURCE_EXT.has(p.slice(dot));
}

// ── Language inference from file extensions ───────────────────────────────────
const EXT_LANG: Record<string, string> = {
  '.py': 'Python', '.pyi': 'Python',
  '.js': 'JavaScript', '.jsx': 'JavaScript',
  '.ts': 'TypeScript', '.tsx': 'TypeScript',
  '.java': 'Java', '.kt': 'Kotlin', '.kts': 'Kotlin', '.scala': 'Scala',
  '.go': 'Go', '.rs': 'Rust',
  '.cpp': 'C++', '.cc': 'C++', '.cxx': 'C++',
  '.c': 'C', '.h': 'C/C++ Header', '.hpp': 'C++ Header',
  '.cs': 'C#', '.rb': 'Ruby', '.php': 'PHP',
  '.swift': 'Swift', '.dart': 'Dart',
  '.m': 'Objective-C', '.mm': 'Objective-C++',
  '.r': 'R', '.lua': 'Lua',
  '.sql': 'SQL', '.sh': 'Shell', '.bash': 'Shell',
  '.vue': 'Vue', '.svelte': 'Svelte',
};

export function inferLanguages(hotspots: DashboardData['hotspots']): string[] {
  const langs = new Set<string>();
  for (const h of hotspots || []) {
    const p = sanitize(h.file).toLowerCase();
    const dot = p.lastIndexOf('.');
    if (dot >= 0) {
      const lang = EXT_LANG[p.slice(dot)];
      if (lang) langs.add(lang);
    }
  }
  return Array.from(langs);
}

// ── Band consistency ──────────────────────────────────────────────────────────
export function canonicalBand(data: DashboardData): string {
  return scoreToBand(data.ml_results?.overall_risk_score);
}

// ── Security status ───────────────────────────────────────────────────────────
export function securityStatus(data: DashboardData): SecurityStatus {
  const raw = data as unknown as {
    scan_status?: string;
    security_scan_status?: string;
    sast_analysis?: { status?: string; scan_status?: string; findings?: unknown[] };
  };
  const stateVal = sanitize(
    raw.security_scan_status || raw.scan_status ||
    raw.sast_analysis?.scan_status || raw.sast_analysis?.status || ''
  ).toUpperCase();

  if (['FAILED','ERROR','INCOMPLETE'].includes(stateVal) || /FAIL/.test(stateVal))
    return { state: 'failed', wording: 'Security scanning did not complete. No security conclusion is available.' };

  if (['NOT_PERFORMED','NOT_RUN','SKIPPED','PENDING','NOT_STARTED'].includes(stateVal))
    return { state: 'not_performed', wording: 'Security scanning was not performed. Security status is not assessed.' };

  if (raw.sast_analysis || ['COMPLETED','COMPLETE','SUCCESS','PASSED'].includes(stateVal)) {
    const findings = raw.sast_analysis?.findings || [];
    return findings.length === 0
      ? { state: 'completed', wording: 'No findings were detected within the completed checks. This does not establish that the repository is free of vulnerabilities.' }
      : { state: 'completed', wording: 'Security scan completed with findings. Security status is based on completed checks.' };
  }
  return { state: 'not_performed', wording: 'Security scanning was not performed. Security status is not assessed.' };
}

// ── Main validation ───────────────────────────────────────────────────────────
export function validateData(data: DashboardData): ValidationWarning[] {
  const w: ValidationWarning[] = [];

  const score = data.ml_results?.overall_risk_score;
  const computedBand = scoreToBand(score);
  const reportedBand = sanitize(data.ml_results?.risk_level).toUpperCase();
  if (reportedBand && reportedBand !== computedBand && reportedBand !== 'MODERATE') {
    w.push({ code: 'BAND_MISMATCH', severity: 'WARN',
      message: `Risk band mismatch: score ${score} maps to ${computedBand} but ml_results.risk_level is "${reportedBand}". Using computed band.` });
  }

  const loc = data.metrics?.lines_of_code;
  if (loc != null && loc === 0) {
    w.push({ code: 'ZERO_LOC', severity: 'WARN', message: 'lines_of_code is 0. Coverage metrics may be unreliable.' });
  }
  if (loc != null && loc < 500) {
    w.push({ code: 'LOW_COVERAGE', severity: 'INFO', message: `Only ${loc} LOC analyzed. Hotspot ranking may not be meaningful for small codebases.` });
  }

  const rankings = data.ml_results?.failure_rankings || [];
  const totalProb = rankings.reduce((s, r) => s + (r.probability ?? 0), 0);
  if (rankings.length > 0 && totalProb > 105) {
    w.push({ code: 'PROB_OVERFLOW', severity: 'WARN',
      message: `Failure scenario probabilities sum to ${totalProb.toFixed(1)}% (expected ≤ 100%). Values shown as-is.` });
  }

  const decisions = data.ai_explanations?.executive_decisions?.decisions || [];
  for (const d of decisions) {
    const target = sanitize(d.measurable_target).toLowerCase();
    if (
      /complexity.*below\s*[01]\b/.test(target) ||
      /complexity.*to\s*0\b/.test(target) ||
      /complexity.*=\s*0/.test(target)
    ) {
      w.push({ code: 'IMPOSSIBLE_TARGET', severity: 'WARN',
        message: `Action "${sanitize(d.decision)}" has a target that implies complexity < 1, which is not physically possible. Flagged for review.` });
    }
  }

  const hasSafeToDeploy = sanitize(data.ai_explanations?.executive_summary).toLowerCase().includes('safe to deploy');
  if (hasSafeToDeploy && !(data as unknown as { release_criteria?: unknown }).release_criteria) {
    w.push({ code: 'SAFE_DEPLOY_NO_CRITERIA', severity: 'WARN',
      message: '"Safe to deploy" language detected but no release_criteria provided. This language should be used only with documented release criteria.' });
  }

  return w;
}
