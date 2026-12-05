import type { AppFieldKey, EmployeeDto } from '@emp/shared';

/** A row as bound to the grid: readable fields only, plus the app fields with unsaved edits. */
export type EmployeeGridRow = EmployeeDto & { readonly _dirty: readonly AppFieldKey[] };

/** Unsaved app-field edits, keyed by employee ID. */
export type DraftEdits = Readonly<Record<string, Partial<Record<AppFieldKey, string | null>>>>;
