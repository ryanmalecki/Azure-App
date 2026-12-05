import { addYears, compareIsoDates, isIsoDate, todayIsoUtc } from './dates';
import { fail, ok, type ValidationResult } from './result';
import { codePointLength, hasControlChars, normalizeText, startsWithFormulaChar } from './text';

/**
 * Validators for app-managed fields (grid inline edit now; `PUT /api/employees/{id}` in Phase 7).
 * Rules: ARCHITECTURE.md §12.3.
 */

export const PREFERRED_NAME_MAX_LENGTH = 100;
export const NEXT_REVIEW_MAX_YEARS_AHEAD = 5;

/** Optional. Empty/whitespace clears the value (null). At most 100 characters, no formula-leading or control characters. */
export function validatePreferredName(raw: unknown): ValidationResult<string | null> {
  if (raw === null || raw === undefined) return ok(null);
  if (typeof raw !== 'string') return fail('invalid_type', 'Preferred name must be text.');
  if (hasControlChars(raw)) {
    return fail('control_characters', 'Preferred name must not contain control characters.');
  }
  const value = normalizeText(raw);
  if (value === '') return ok(null);
  if (startsWithFormulaChar(value)) {
    return fail('formula_characters', 'Preferred name must not start with =, +, -, @ (formula characters).');
  }
  if (codePointLength(value) > PREFERRED_NAME_MAX_LENGTH) {
    return fail('too_long', `Preferred name must be at most ${PREFERRED_NAME_MAX_LENGTH} characters.`);
  }
  return ok(value);
}

/**
 * Optional. Must be a valid `YYYY-MM-DD` date, on or after the employee's hire date, and no more than
 * five years after today.
 */
export function validateNextReviewDate(
  raw: unknown,
  hireDate: string | null | undefined,
  today: string = todayIsoUtc(),
): ValidationResult<string | null> {
  if (raw === null || raw === undefined || raw === '') return ok(null);
  if (typeof raw !== 'string' || !isIsoDate(raw.trim())) {
    return fail('invalid_date', 'Next review date must be a valid date (YYYY-MM-DD).');
  }
  const value = raw.trim();
  if (hireDate && compareIsoDates(value, hireDate) < 0) {
    return fail('before_hire_date', `Next review date must be on or after the hire date (${hireDate}).`);
  }
  const max = addYears(today, NEXT_REVIEW_MAX_YEARS_AHEAD);
  if (compareIsoDates(value, max) > 0) {
    return fail('too_far_ahead', `Next review date must be no later than ${max} (${NEXT_REVIEW_MAX_YEARS_AHEAD} years from today).`);
  }
  return ok(value);
}

export interface AppFieldContext {
  readonly hireDate?: string | null;
  readonly today?: string;
}

/** Dispatches to the validator for an app field. Unknown or non-app fields are rejected. */
export function validateAppField(
  fieldKey: string,
  raw: unknown,
  ctx: AppFieldContext = {},
): ValidationResult<string | null> {
  switch (fieldKey) {
    case 'preferredName':
      return validatePreferredName(raw);
    case 'nextReviewDate':
      return validateNextReviewDate(raw, ctx.hireDate, ctx.today);
    default:
      return fail('not_app_field', 'This field cannot be edited.');
  }
}
