import { addDays, compareIsoDates, isIsoDate, toIsoDate, todayIsoUtc } from '../validation/dates';
import { fail, ok, type ValidationError, type ValidationResult } from '../validation/result';
import { codePointLength, hasControlChars, normalizeText, startsWithFormulaChar } from '../validation/text';
import { UPLOAD_ERROR_CODES as E } from './error-codes';
import { EMP_V1_HEADERS, EMP_V1_HEADER_TO_FIELD, EMP_V1_RULES } from './template-emp-v1';

/**
 * Upload validators for template EMP-v1 (ARCHITECTURE.md §4.5.4). These run on the server in the
 * Phase 8 ingestion pipeline. They are NOT wired to the grid: upload fields are read-only in the UI.
 */

function isBlank(raw: unknown): boolean {
  return raw === null || raw === undefined || (typeof raw === 'string' && raw.trim() === '');
}

/** `^[A-Z0-9-]{1,20}$` after trim + uppercase. Returns the canonical (uppercase) ID. */
export function validateEmployeeId(raw: unknown): ValidationResult<string> {
  if (isBlank(raw)) return fail(E.required, 'EmployeeId is required.');
  let text: string;
  if (typeof raw === 'string') text = raw;
  else if (typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= 0) text = String(raw);
  else return fail(E.invalidType, 'EmployeeId must be text.');
  const value = text.trim().toUpperCase();
  if (!EMP_V1_RULES.employeeIdPattern.test(value)) {
    return fail(E.invalidEmployeeId, 'EmployeeId must be 1 to 20 characters: letters, digits or hyphens.');
  }
  return ok(value);
}

/** FirstName / LastName: required, 1 to 100 characters after trim/NFC, no control or formula-leading characters. */
export function validatePersonName(raw: unknown, header = 'Name'): ValidationResult<string> {
  if (isBlank(raw)) return fail(E.required, `${header} is required.`);
  if (typeof raw !== 'string') return fail(E.invalidType, `${header} must be text.`);
  if (hasControlChars(raw)) return fail(E.controlCharacters, `${header} must not contain control characters.`);
  const value = normalizeText(raw);
  if (startsWithFormulaChar(value)) {
    return fail(E.formulaCharacters, `${header} must not start with =, +, -, @ (formula characters).`);
  }
  if (codePointLength(value) > EMP_V1_RULES.nameMaxLength) {
    return fail(E.tooLong, `${header} must be at most ${EMP_V1_RULES.nameMaxLength} characters.`);
  }
  return ok(value);
}

const PLAIN_DECIMAL = /^\d+(\.\d+)?$/;
const THOUSANDS_DECIMAL = /^\d{1,3}(,\d{3})+(\.\d+)?$/;
const CURRENCY = /[$€£¥₹¤]|\b(USD|EUR|GBP|CAD|AUD)\b/i;

/** Salary: decimal > 0, at most 2 decimal places, at most 10,000,000; no currency symbols; thousands separators stripped in text. */
export function validateSalary(raw: unknown): ValidationResult<number> {
  if (isBlank(raw)) return fail(E.required, 'Salary is required.');
  let value: number;
  let decimals: number;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return fail(E.invalidNumber, 'Salary must be a number.');
    value = raw;
    const scaled = raw * 10 ** EMP_V1_RULES.salaryScale;
    decimals = Math.abs(scaled - Math.round(scaled)) < 1e-6 ? 0 : EMP_V1_RULES.salaryScale + 1;
  } else if (typeof raw === 'string') {
    const text = raw.trim();
    if (CURRENCY.test(text)) return fail(E.currencySymbol, 'Salary must not include a currency symbol.');
    if (text.startsWith('-')) return fail(E.notPositive, 'Salary must be greater than 0.');
    if (!PLAIN_DECIMAL.test(text) && !THOUSANDS_DECIMAL.test(text)) {
      return fail(E.invalidNumber, 'Salary must be a number (e.g. 85000 or 85,000.50).');
    }
    const plain = text.replace(/,/g, '');
    value = Number(plain);
    decimals = plain.includes('.') ? (plain.split('.')[1] ?? '').replace(/0+$/, '').length : 0;
  } else {
    return fail(E.invalidType, 'Salary must be a number.');
  }
  if (!(value > 0)) return fail(E.notPositive, 'Salary must be greater than 0.');
  if (decimals > EMP_V1_RULES.salaryScale) {
    return fail(E.tooManyDecimals, `Salary must have at most ${EMP_V1_RULES.salaryScale} decimal places.`);
  }
  if (value > EMP_V1_RULES.salaryMax) {
    return fail(E.tooLarge, `Salary must be at most ${EMP_V1_RULES.salaryMax.toLocaleString('en-US')}.`);
  }
  return ok(Math.round(value * 100) / 100);
}

/**
 * HireDate: `YYYY-MM-DD` text, or a date-only `Date` (xlsx date cell, parsed as UTC midnight).
 * Must be on or after 1900-01-01 and no later than today + 365 days.
 */
export function validateHireDate(raw: unknown, today: string = todayIsoUtc()): ValidationResult<string> {
  if (isBlank(raw)) return fail(E.required, 'HireDate is required.');
  let value: string;
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return fail(E.invalidDate, 'HireDate must be a valid date.');
    if (raw.getUTCHours() || raw.getUTCMinutes() || raw.getUTCSeconds() || raw.getUTCMilliseconds()) {
      return fail(E.dateHasTime, 'HireDate must be a date without a time.');
    }
    value = toIsoDate(raw);
  } else if (typeof raw === 'string') {
    value = raw.trim();
    if (!isIsoDate(value)) return fail(E.invalidDate, 'HireDate must be a valid date in YYYY-MM-DD format.');
  } else {
    return fail(E.invalidType, 'HireDate must be a date.');
  }
  if (compareIsoDates(value, EMP_V1_RULES.hireDateMin) < 0) {
    return fail(E.dateTooEarly, `HireDate must be on or after ${EMP_V1_RULES.hireDateMin}.`);
  }
  const max = addDays(today, EMP_V1_RULES.hireDateMaxDaysAhead);
  if (compareIsoDates(value, max) > 0) {
    return fail(E.dateTooLate, `HireDate must be no later than ${max}.`);
  }
  return ok(value);
}

export interface HeaderValidation {
  readonly ok: boolean;
  readonly missing: readonly string[];
  readonly unknown: readonly string[];
  readonly duplicate: readonly string[];
  /** Index in the input header row to field key, for recognised columns. */
  readonly columnMap: ReadonlyMap<number, string>;
}

/**
 * Header row check: case-insensitive, trimmed, any order. Missing or duplicate required headers fail
 * the batch; unknown columns are ignored (reported as warnings).
 */
export function validateTemplateHeaders(headers: readonly string[]): HeaderValidation {
  const expected = new Map(EMP_V1_HEADERS.map((h) => [h.toLowerCase(), h]));
  const seen = new Set<string>();
  const unknown: string[] = [];
  const duplicate: string[] = [];
  const columnMap = new Map<number, string>();
  headers.forEach((raw, index) => {
    const canonical = expected.get(raw.trim().toLowerCase());
    if (!canonical) {
      unknown.push(raw);
      return;
    }
    if (seen.has(canonical)) {
      duplicate.push(canonical);
      return;
    }
    seen.add(canonical);
    columnMap.set(index, EMP_V1_HEADER_TO_FIELD[canonical] as string);
  });
  const missing = EMP_V1_HEADERS.filter((h) => !seen.has(h));
  return { ok: missing.length === 0 && duplicate.length === 0, missing, unknown, duplicate, columnMap };
}

export interface CanonicalUploadRow {
  readonly employeeId: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly salary: number;
  readonly hireDate: string;
}

export interface FieldError extends ValidationError {
  readonly fieldKey: string | null;
}

export type UploadRowResult =
  | { readonly ok: true; readonly value: CanonicalUploadRow }
  | { readonly ok: false; readonly errors: readonly FieldError[] };

/** Validates one data row keyed by field key. Collects every field error (not just the first). */
export function validateUploadRow(
  row: Readonly<Record<string, unknown>>,
  today: string = todayIsoUtc(),
): UploadRowResult {
  const errors: FieldError[] = [];
  const pick = <T>(fieldKey: string, r: ValidationResult<T>): T | undefined => {
    if (r.ok) return r.value;
    errors.push({ fieldKey, ...r.error });
    return undefined;
  };
  const employeeId = pick('employeeId', validateEmployeeId(row['employeeId']));
  const firstName = pick('firstName', validatePersonName(row['firstName'], 'FirstName'));
  const lastName = pick('lastName', validatePersonName(row['lastName'], 'LastName'));
  const salary = pick('salary', validateSalary(row['salary']));
  const hireDate = pick('hireDate', validateHireDate(row['hireDate'], today));
  if (
    errors.length > 0 ||
    employeeId === undefined ||
    firstName === undefined ||
    lastName === undefined ||
    salary === undefined ||
    hireDate === undefined
  ) {
    return { ok: false, errors };
  }
  return { ok: true, value: { employeeId, firstName, lastName, salary, hireDate } };
}

/** Returns canonical employee IDs that occur more than once (all affected rows are rejected). */
export function findDuplicateEmployeeIds(ids: readonly string[]): ReadonlySet<string> {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const id of ids) {
    const key = id.trim().toUpperCase();
    if (seen.has(key)) dupes.add(key);
    else seen.add(key);
  }
  return dupes;
}
