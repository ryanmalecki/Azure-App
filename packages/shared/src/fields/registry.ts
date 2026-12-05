import type { FieldDef } from './field-def';

/**
 * Field Registry (ARCHITECTURE.md §4.4). Adding an upload field requires a migration, a template
 * version bump (EMP-v2) and a HASH_VERSION bump.
 */
export const HASH_VERSION = 1;

export const FIELD_REGISTRY: readonly FieldDef[] = [
  // Upload-sourced (template EMP-v1). Read-only in the grid for every role.
  { key: 'employeeId', label: 'Employee ID', dataType: 'string', sensitivity: 'internal', source: 'upload', includeInUploadHash: true, templateHeader: 'EmployeeId', caseInsensitive: true, requiredInUpload: true, validators: ['employeeId'] },
  { key: 'firstName', label: 'First name', dataType: 'string', sensitivity: 'internal', source: 'upload', includeInUploadHash: true, templateHeader: 'FirstName', requiredInUpload: true, validators: ['personName'] },
  { key: 'lastName', label: 'Last name', dataType: 'string', sensitivity: 'internal', source: 'upload', includeInUploadHash: true, templateHeader: 'LastName', requiredInUpload: true, validators: ['personName'] },
  { key: 'salary', label: 'Salary', dataType: 'decimal', sensitivity: 'confidential', source: 'upload', includeInUploadHash: true, templateHeader: 'Salary', scale: 2, requiredInUpload: true, validators: ['salary'] },
  { key: 'hireDate', label: 'Hire date', dataType: 'date', sensitivity: 'internal', source: 'upload', includeInUploadHash: true, templateHeader: 'HireDate', requiredInUpload: true, validators: ['hireDate'] },

  // App-managed sample fields. Editable inline per role.
  { key: 'preferredName', label: 'Preferred name', dataType: 'string', sensitivity: 'internal', source: 'app', validators: ['preferredName'] },
  { key: 'nextReviewDate', label: 'Next review date', dataType: 'date', sensitivity: 'internal', source: 'app', validators: ['nextReviewDate'] },

  // System fields (not shown in the Phase 2 grid; listed so the matrix covers them).
  { key: 'createdAtUtc', label: 'Created at (UTC)', dataType: 'date', sensitivity: 'internal', source: 'system', systemClass: 'audit', validators: [] },
  { key: 'createdBy', label: 'Created by', dataType: 'string', sensitivity: 'internal', source: 'system', systemClass: 'audit', validators: [] },
  { key: 'updatedAtUtc', label: 'Updated at (UTC)', dataType: 'date', sensitivity: 'internal', source: 'system', systemClass: 'audit', validators: [] },
  { key: 'updatedBy', label: 'Updated by', dataType: 'string', sensitivity: 'internal', source: 'system', systemClass: 'audit', validators: [] },
  { key: 'isDeleted', label: 'Deleted', dataType: 'boolean', sensitivity: 'internal', source: 'system', systemClass: 'lifecycle', validators: [] },
  { key: 'deletionSource', label: 'Deletion source', dataType: 'string', sensitivity: 'internal', source: 'system', systemClass: 'lifecycle', validators: [] },
  { key: 'deletedAtUtc', label: 'Deleted at (UTC)', dataType: 'date', sensitivity: 'internal', source: 'system', systemClass: 'lifecycle', validators: [] },
  { key: 'deletedByUploadBatchId', label: 'Deleted by batch', dataType: 'string', sensitivity: 'internal', source: 'system', systemClass: 'lifecycle', validators: [] },
  { key: 'lastUploadBatchId', label: 'Last upload batch', dataType: 'string', sensitivity: 'internal', source: 'system', systemClass: 'lifecycle', validators: [] },
  { key: 'uploadHash', label: 'Upload hash', dataType: 'string', sensitivity: 'confidential', source: 'system', systemClass: 'secret', validators: [] },
];

const BY_KEY: ReadonlyMap<string, FieldDef> = new Map(FIELD_REGISTRY.map((f) => [f.key, f]));

export function getFieldDef(key: string): FieldDef | undefined {
  return BY_KEY.get(key);
}

export function isInUploadHash(field: FieldDef): boolean {
  return field.includeInUploadHash ?? field.source === 'upload';
}

/** Upload fields in registry order. */
export const UPLOAD_FIELDS: readonly FieldDef[] = FIELD_REGISTRY.filter((f) => f.source === 'upload');

/** Fields covered by the upload change hash, sorted byte-wise by key (§4.5.5 canonical order). */
export const UPLOAD_HASH_FIELDS: readonly FieldDef[] = FIELD_REGISTRY.filter(isInUploadHash)
  .slice()
  .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

/** Columns shown in the employee grid, in display order. Visibility is decided by the RBAC helpers. */
export const EMPLOYEE_GRID_FIELD_KEYS = [
  'employeeId',
  'firstName',
  'lastName',
  'preferredName',
  'salary',
  'hireDate',
  'nextReviewDate',
] as const;
