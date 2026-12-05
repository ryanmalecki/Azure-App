/** Validation result shared by app-field and upload validators. Messages never echo the input value. */
export interface ValidationError {
  readonly code: string;
  readonly message: string;
}

export type ValidationResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: ValidationError };

export function ok<T>(value: T): ValidationResult<T> {
  return { ok: true, value };
}

export function fail<T = never>(code: string, message: string): ValidationResult<T> {
  return { ok: false, error: { code, message } };
}
