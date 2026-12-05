import { UPLOAD_FIELDS } from '../fields/registry';

/** Upload template EMP-v1 (ARCHITECTURE.md §4.5.4). Headers are fixed; no aliases. */
export const TEMPLATE_VERSION = 'EMP-v1';

/** Exact template headers, derived from the Field Registry so they cannot drift. */
export const EMP_V1_HEADERS: readonly string[] = UPLOAD_FIELDS.map((f) => {
  if (!f.templateHeader) throw new Error(`Upload field ${f.key} has no templateHeader`);
  return f.templateHeader;
});

/** Header (as in the template) to field key. */
export const EMP_V1_HEADER_TO_FIELD: Readonly<Record<string, string>> = Object.fromEntries(
  UPLOAD_FIELDS.map((f) => [f.templateHeader as string, f.key]),
);

export const EMP_V1_XLSX_SHEET = 'Employees';

/** File limits (§4.5.3). Enforced server-side from Phase 8; also used for client pre-checks (8B). */
export const UPLOAD_LIMITS = {
  maxFileBytes: 20 * 1024 * 1024,
  maxRows: 100_000,
  maxColumns: 100,
  maxXlsxUncompressedBytes: 200 * 1024 * 1024,
  allowedExtensions: ['.csv', '.xlsx'],
} as const;

/** Rule constants used by the EMP-v1 validators. */
export const EMP_V1_RULES = {
  employeeIdPattern: /^[A-Z0-9-]{1,20}$/,
  nameMaxLength: 100,
  salaryMax: 10_000_000,
  salaryScale: 2,
  hireDateMin: '1900-01-01',
  hireDateMaxDaysAhead: 365,
} as const;
