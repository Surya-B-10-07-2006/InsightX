// ─── InsightX PDF Design System ──────────────────────────────────────────────
// Page: A4 landscape  297 × 210 mm
// Grid: 14 mm outer margins, 6 mm gutter, 12 columns
// Baseline: 5 mm vertical rhythm unit

export type RGB = [number, number, number];

// ── Palette ───────────────────────────────────────────────────────────────────
export const C = {
  NAVY:       [24,  43,  73]  as RGB,
  INK:        [28,  38,  50]  as RGB,
  MUTED:      [92,  108, 124] as RGB,
  PALE:       [246, 248, 251] as RGB,
  WHITE:      [255, 255, 255] as RGB,
  BORDER:     [210, 218, 228] as RGB,
  RED:        [186, 55,  55]  as RGB,
  AMBER:      [181, 122, 34]  as RGB,
  GREEN:      [42,  126, 78]  as RGB,
  BLUE:       [52,  108, 156] as RGB,
  RED_TINT:   [253, 237, 237] as RGB,
  AMBER_TINT: [254, 247, 230] as RGB,
  GREEN_TINT: [232, 248, 239] as RGB,
  BLUE_TINT:  [232, 242, 252] as RGB,
  BAR_POS:    [186, 55,  55]  as RGB,
  BAR_NEG:    [42,  126, 78]  as RGB,
};

// ── Page geometry ─────────────────────────────────────────────────────────────
export const PAGE: Record<string, number> = {
  W:         297,
  H:         210,
  ML:        14,
  MT:        26,
  FOOTER_Y:  200,
  HEADER_H:  18,
  CONTENT_W: 269,
  CONTENT_H: 172,
  GUTTER:    6,
};

// ── Type scale (pt) ───────────────────────────────────────────────────────────
export const T: Record<string, number> = {
  DISPLAY: 22,
  H1:      15,
  H2:      11,
  BODY:    9,
  SMALL:   7.5,
  CAPTION: 6.5,
  LINE_H:  1.4,
};

// ── Spacing (mm) ──────────────────────────────────────────────────────────────
export const SP: Record<string, number> = {
  XS: 2,
  SM: 4,
  MD: 6,
  LG: 10,
  XL: 14,
};

// ── Band ──────────────────────────────────────────────────────────────────────
export type Band = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';

export function scoreToBand(score: number | null | undefined): Band {
  if (score == null || isNaN(Number(score))) return 'UNKNOWN';
  const s = Number(score);
  if (s >= 75) return 'CRITICAL';
  if (s >= 50) return 'HIGH';
  if (s >= 25) return 'MEDIUM';
  return 'LOW';
}

export function bandColor(band: Band): RGB {
  switch (band) {
    case 'CRITICAL': return C.RED;
    case 'HIGH':     return C.AMBER;
    case 'MEDIUM':   return C.BLUE;
    case 'LOW':      return C.GREEN;
    default:         return C.MUTED;
  }
}

export function bandTint(band: Band): RGB {
  switch (band) {
    case 'CRITICAL': return C.RED_TINT;
    case 'HIGH':     return C.AMBER_TINT;
    case 'MEDIUM':   return C.BLUE_TINT;
    case 'LOW':      return C.GREEN_TINT;
    default:         return C.PALE;
  }
}

export function severityColor(sev: string): RGB {
  switch ((sev || '').toUpperCase()) {
    case 'CRITICAL': return C.RED;
    case 'HIGH':     return C.AMBER;
    case 'MEDIUM':   return C.BLUE;
    case 'LOW':      return C.GREEN;
    default:         return C.MUTED;
  }
}

export function severityTint(sev: string): RGB {
  switch ((sev || '').toUpperCase()) {
    case 'CRITICAL': return C.RED_TINT;
    case 'HIGH':     return C.AMBER_TINT;
    case 'MEDIUM':   return C.BLUE_TINT;
    case 'LOW':      return C.GREEN_TINT;
    default:         return C.PALE;
  }
}
