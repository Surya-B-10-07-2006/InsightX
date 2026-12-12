// Backward-compatible re-export shim.
// All consumers that import from './pdfReport' continue to work unchanged.
export { generatePDFReport } from './pdf/export';
export { sanitize as sanitizeTemplateText } from './pdf/validate';
export { securityStatus } from './pdf/validate';
export type { SecurityScanState } from './pdf/validate';
