/**
 * Employee DTO (API shape from Phase 7). Fields the caller's roles cannot read are omitted by the
 * server (see `projectReadableFields`), hence the optional properties.
 */
export interface EmployeeDto {
  readonly employeeId: string;
  readonly firstName?: string;
  readonly lastName?: string;
  /** Confidential: HR Admin and System Admin only. */
  readonly salary?: number | null;
  /** `YYYY-MM-DD`. */
  readonly hireDate?: string;
  readonly preferredName?: string | null;
  /** `YYYY-MM-DD`. */
  readonly nextReviewDate?: string | null;
  // System fields (H/S only for lifecycle fields).
  readonly isDeleted?: boolean;
  readonly deletionSource?: 'UI' | 'Upload' | 'Feed' | null;
  readonly deletedAtUtc?: string | null;
  readonly deletedByUploadBatchId?: string | null;
  readonly lastUploadBatchId?: string | null;
  readonly createdAtUtc?: string;
  readonly createdBy?: string;
  readonly updatedAtUtc?: string;
  readonly updatedBy?: string;
  /** ETag source for optimistic concurrency (Phase 7). */
  readonly version?: string;
}

/** Keys of app-managed fields that the grid/API may write. */
export type AppFieldKey = 'preferredName' | 'nextReviewDate';

export const APP_FIELD_KEYS: readonly AppFieldKey[] = ['preferredName', 'nextReviewDate'];

/** Body of `PUT /api/employees/{id}` (Phase 7): app fields only; upload fields are rejected with 403. */
export type UpdateEmployeeAppFieldsRequest = Partial<Record<AppFieldKey, string | null>>;
