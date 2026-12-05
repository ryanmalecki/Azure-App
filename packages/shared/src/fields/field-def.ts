/** Field Registry types (ARCHITECTURE.md §4.4). */

export type FieldDataType = 'string' | 'decimal' | 'date' | 'boolean';
export type FieldSensitivity = 'internal' | 'confidential';
/** upload = written only by the ingestion pipeline; app = editable in the grid/API; system = server-managed. */
export type FieldSource = 'upload' | 'app' | 'system';

/**
 * Visibility class for `system` fields. The §8.3 matrix gives system fields three different audiences
 * that `sensitivity` alone cannot express:
 * - `audit`: created/updated stamps, readable by every role;
 * - `lifecycle`: soft-delete and batch metadata, HR Admin and System Admin only;
 * - `secret`: never exposed (e.g. `uploadHash`).
 */
export type SystemFieldClass = 'audit' | 'lifecycle' | 'secret';

/** Names of validators in `validation/` and `uploads/`, referenced by the registry. */
export type ValidatorRef =
  | 'employeeId'
  | 'personName'
  | 'salary'
  | 'hireDate'
  | 'preferredName'
  | 'nextReviewDate';

export interface FieldDef {
  readonly key: string;
  readonly label: string;
  readonly dataType: FieldDataType;
  readonly sensitivity: FieldSensitivity;
  readonly source: FieldSource;
  /** Required when `source === 'system'`. */
  readonly systemClass?: SystemFieldClass;
  /** Defaults to `source === 'upload'`. Only allowed on upload fields. */
  readonly includeInUploadHash?: boolean;
  /** Exact header in the current upload template (upload fields only). */
  readonly templateHeader?: string;
  readonly caseInsensitive?: boolean;
  /** Decimal places for `decimal` fields. */
  readonly scale?: number;
  readonly requiredInUpload?: boolean;
  readonly validators: readonly ValidatorRef[];
}
