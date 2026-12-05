/** Stable error codes for upload validation (EMP-v1). Messages never include cell values. */
export const UPLOAD_ERROR_CODES = {
  required: 'required',
  invalidType: 'invalid_type',
  invalidEmployeeId: 'invalid_employee_id',
  duplicateEmployeeId: 'duplicate_employee_id',
  tooLong: 'too_long',
  controlCharacters: 'control_characters',
  formulaCharacters: 'formula_characters',
  invalidNumber: 'invalid_number',
  currencySymbol: 'currency_symbol',
  notPositive: 'not_positive',
  tooManyDecimals: 'too_many_decimals',
  tooLarge: 'too_large',
  invalidDate: 'invalid_date',
  dateHasTime: 'date_has_time',
  dateTooEarly: 'date_too_early',
  dateTooLate: 'date_too_late',
  missingColumn: 'missing_column',
  unknownColumn: 'unknown_column',
  duplicateColumn: 'duplicate_column',
} as const;

export type UploadErrorCode = (typeof UPLOAD_ERROR_CODES)[keyof typeof UPLOAD_ERROR_CODES];
