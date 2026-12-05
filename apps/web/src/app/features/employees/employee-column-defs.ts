import type { ColDef, IErrorValidationParams } from 'ag-grid-community';
import {
  canRead,
  canWrite,
  EMPLOYEE_GRID_FIELD_KEYS,
  getFieldDef,
  validateAppField,
  type FieldDef,
  type Role,
} from '@emp/shared';
import type { EmployeeGridRow } from './employee.model';

export const UPLOAD_FIELD_TOOLTIP = 'Comes from HR uploads. Read-only here; change it via an upload.';
export const APP_FIELD_READONLY_TOOLTIP = 'Your role cannot edit this field.';
export const APP_FIELD_EDITABLE_TOOLTIP = 'Editable. Double-click or press Enter to edit; Save to commit.';

const salaryFormat = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function cellDataTypeOf(field: FieldDef): ColDef['cellDataType'] {
  switch (field.dataType) {
    case 'decimal':
      return 'number';
    case 'date':
      return 'dateString';
    case 'boolean':
      return 'boolean';
    default:
      return 'text';
  }
}

export interface ColumnDefOptions {
  /** Called with the live validation message (or null) while an app-field editor is open. */
  readonly onValidation?: (message: string | null) => void;
}

/**
 * Builds the employee grid columns for the given roles (ARCHITECTURE.md §12.2). Pure function, so it is
 * unit-testable in Phase 3.
 *
 * - Columns the roles cannot read are NOT created (not merely hidden), e.g. salary for Viewer/Editor.
 * - Editability comes only from the shared `canWrite`, which is false for every non-`app` field.
 */
export function buildEmployeeColumnDefs(
  roles: readonly Role[],
  options: ColumnDefOptions = {},
): ColDef<EmployeeGridRow>[] {
  const defs: ColDef<EmployeeGridRow>[] = [];

  for (const key of EMPLOYEE_GRID_FIELD_KEYS) {
    const field = getFieldDef(key);
    if (!field || !canRead(roles, key)) continue;

    const base: ColDef<EmployeeGridRow> = {
      colId: key,
      field: key,
      headerName: field.label,
      cellDataType: cellDataTypeOf(field),
    };

    if (key === 'employeeId') {
      base.pinned = 'left';
      base.lockPinned = true;
    }
    if (key === 'salary') {
      base.valueFormatter = (p) => (typeof p.value === 'number' ? salaryFormat.format(p.value) : '');
      base.type = 'rightAligned';
    }

    if (field.source !== 'app') {
      defs.push({
        ...base,
        editable: false,
        cellClass: 'cell-readonly',
        headerClass: 'header-readonly',
        headerTooltip: `${field.label}: ${UPLOAD_FIELD_TOOLTIP}`,
        tooltip: UPLOAD_FIELD_TOOLTIP,
      });
      continue;
    }

    const writable = canWrite(roles, key);
    defs.push({
      ...base,
      // §12.2: editable only for app fields the role can write, and never on deleted rows.
      editable: writable ? (p) => !p.data?.isDeleted : false,
      cellClass: writable ? 'cell-editable' : 'cell-readonly-app',
      headerClass: writable ? 'header-editable' : undefined,
      headerTooltip: `${field.label}: ${writable ? APP_FIELD_EDITABLE_TOOLTIP : APP_FIELD_READONLY_TOOLTIP}`,
      cellClassRules: { 'cell-dirty': (p) => p.data?._dirty.includes(key as never) ?? false },
      cellEditorParams: writable
        ? {
            // Editor-level validation: keeps the editor open and shows why (invalidEditValueMode 'block').
            getValidationErrors: (p: IErrorValidationParams<EmployeeGridRow>) => {
              const res = validateAppField(key, p.value, { hireDate: p.cellEditorParams.data?.hireDate ?? null });
              const message = res.ok ? null : res.error.message;
              options.onValidation?.(message);
              return message ? [message] : null;
            },
          }
        : undefined,
    });
  }

  return defs;
}
