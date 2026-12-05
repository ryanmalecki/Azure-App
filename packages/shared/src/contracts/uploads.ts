/** Upload DTOs (ARCHITECTURE.md §9.2). Used from Phase 8. */

export type UploadMode = 'Full' | 'Delta';

export type UploadBatchStatus =
  | 'Received' | 'Scanning' | 'Quarantined' | 'Parsing' | 'Rejected' | 'Previewed'
  | 'Held' | 'Applying' | 'Applied' | 'Failed' | 'Cancelled' | 'Superseded';

export interface UploadBatchDto {
  uploadBatchId: string;
  source: 'Manual' | 'Feed';
  mode: UploadMode;
  fileName: string;
  fileSizeBytes: number;
  fileSha256: string;
  templateVersion: string;
  status: UploadBatchStatus;
  submittedBy: string;
  appliedBy: string | null;
  receivedAtUtc: string;
  validatedAtUtc: string | null;
  appliedAtUtc: string | null;
  activeEmployeesAtPreview: number;
  counts: {
    total: number; inserted: number; updated: number; unchanged: number;
    deleted: number; restored: number; rejected: number;
  };
  deletionConfirmationRequired: boolean;
  holdReasons: string[];
  warnings: { code: string; message: string }[];
  duplicateOfBatchId: string | null;
  version: string;
}

export type UploadRowAction = 'INSERT' | 'UPDATE' | 'UNCHANGED' | 'DELETE' | 'RESTORE' | 'REJECTED';

export interface UploadRowResultDto {
  sourceRowNumber: number | null;
  employeeId: string | null;
  action: UploadRowAction;
  employeeName?: string;
  previouslyDeleted?: { source: 'UI' | 'Upload' | 'Feed'; atUtc: string; batchId?: string };
  changes?: { fieldKey: string; oldValue: string | null; newValue: string | null }[];
  errors?: { fieldKey: string | null; code: string; message: string }[];
}
