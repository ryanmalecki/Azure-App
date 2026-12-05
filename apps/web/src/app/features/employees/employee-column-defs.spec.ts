import type { CellClassParams, ColDef, EditableCallbackParams, IErrorValidationParams } from 'ag-grid-community';
import type { Role } from '@emp/shared';
import {
  APP_FIELD_EDITABLE_TOOLTIP,
  APP_FIELD_READONLY_TOOLTIP,
  buildEmployeeColumnDefs,
  UPLOAD_FIELD_TOOLTIP,
} from './employee-column-defs';
import type { EmployeeGridRow } from './employee.model';

type Def = ColDef<EmployeeGridRow>;

/** Expected columns per role, from ARCHITECTURE.md §8.3 and §12.2 (hidden columns are not created). */
const NON_SALARY_COLUMNS = ['employeeId', 'firstName', 'lastName', 'preferredName', 'hireDate', 'nextReviewDate'];
const ALL_COLUMNS = ['employeeId', 'firstName', 'lastName', 'preferredName', 'salary', 'hireDate', 'nextReviewDate'];
const UPLOAD_COLUMNS = ['employeeId', 'firstName', 'lastName', 'salary', 'hireDate'];
const APP_COLUMNS = ['preferredName', 'nextReviewDate'];

const EXPECTED: readonly { role: Role; columns: string[]; appEditable: boolean }[] = [
  { role: 'viewer', columns: NON_SALARY_COLUMNS, appEditable: false },
  { role: 'editor', columns: NON_SALARY_COLUMNS, appEditable: true },
  { role: 'hr_admin', columns: ALL_COLUMNS, appEditable: true },
  { role: 'system_admin', columns: ALL_COLUMNS, appEditable: true },
];

function row(overrides: Partial<EmployeeGridRow> = {}): EmployeeGridRow {
  return { employeeId: 'SYN-1', hireDate: '2020-05-10', _dirty: [], ...overrides };
}

/** Resolves a ColDef's `editable` (boolean or callback) for a given row. */
function isEditable(def: Def, data: EmployeeGridRow): boolean {
  const e = def.editable;
  if (typeof e === 'function') return e({ data } as EditableCallbackParams<EmployeeGridRow>);
  return e === true;
}

function byId(defs: Def[], id: string): Def {
  const def = defs.find((d) => d.colId === id);
  if (!def) throw new Error(`column ${id} not found`);
  return def;
}

describe('buildEmployeeColumnDefs', () => {
  describe.each(EXPECTED)('as $role', ({ role, columns, appEditable }) => {
    const defs = buildEmployeeColumnDefs([role]);

    it('creates exactly the readable columns, in display order', () => {
      expect(defs.map((d) => d.colId)).toEqual(columns);
      expect(defs.map((d) => d.field)).toEqual(columns);
    });

    it('never makes an upload column editable', () => {
      for (const def of defs.filter((d) => UPLOAD_COLUMNS.includes(d.colId as string))) {
        expect(def.editable).toBe(false);
        expect(isEditable(def, row())).toBe(false);
        expect(def.tooltip).toBe(UPLOAD_FIELD_TOOLTIP);
        expect(def.cellClass).toBe('cell-readonly');
      }
    });

    it(`app columns are ${appEditable ? '' : 'NOT '}editable`, () => {
      for (const id of APP_COLUMNS) {
        const def = byId(defs, id);
        expect(isEditable(def, row())).toBe(appEditable);
        expect(def.cellClass).toBe(appEditable ? 'cell-editable' : 'cell-readonly-app');
        expect(def.headerTooltip).toContain(appEditable ? APP_FIELD_EDITABLE_TOOLTIP : APP_FIELD_READONLY_TOOLTIP);
        expect(def.cellEditorParams === undefined).toBe(!appEditable);
      }
    });

    it('app columns are never editable on a deleted row', () => {
      for (const id of APP_COLUMNS) {
        expect(isEditable(byId(defs, id), row({ isDeleted: true }))).toBe(false);
      }
    });
  });

  it('Viewer and Editor get no salary column at all (not merely hidden)', () => {
    for (const role of ['viewer', 'editor'] as Role[]) {
      const defs = buildEmployeeColumnDefs([role]);
      expect(defs.some((d) => d.colId === 'salary' || d.field === 'salary')).toBe(false);
      expect(defs.some((d) => d.hide === true)).toBe(false);
    }
  });

  it('HR Admin sees salary, read-only and formatted with 2 decimals', () => {
    const salary = byId(buildEmployeeColumnDefs(['hr_admin']), 'salary');
    expect(salary.editable).toBe(false);
    const fmt = salary.valueFormatter as (p: { value: unknown }) => string;
    expect(fmt({ value: 88500.5 })).toBe('88,500.50');
    expect(fmt({ value: null })).toBe('');
  });

  it('employeeId is pinned left', () => {
    const id = byId(buildEmployeeColumnDefs(['viewer']), 'employeeId');
    expect(id.pinned).toBe('left');
    expect(id.lockPinned).toBe(true);
  });

  it('multiple roles are a union: viewer + hr_admin sees salary and can edit app fields', () => {
    const defs = buildEmployeeColumnDefs(['viewer', 'hr_admin']);
    expect(defs.map((d) => d.colId)).toEqual(ALL_COLUMNS);
    expect(isEditable(byId(defs, 'preferredName'), row())).toBe(true);
    expect(byId(defs, 'salary').editable).toBe(false);
  });

  it('no roles -> no columns', () => {
    expect(buildEmployeeColumnDefs([])).toEqual([]);
  });

  it('flags dirty app cells via cellClassRules', () => {
    const def = byId(buildEmployeeColumnDefs(['editor']), 'preferredName');
    const rule = (def.cellClassRules as Record<string, (p: CellClassParams<EmployeeGridRow>) => boolean>)['cell-dirty'];
    expect(rule?.({ data: row({ _dirty: ['preferredName'] }) } as CellClassParams<EmployeeGridRow>)).toBe(true);
    expect(rule?.({ data: row({ _dirty: ['nextReviewDate'] }) } as CellClassParams<EmployeeGridRow>)).toBe(false);
  });

  describe('editor-level validation (getValidationErrors)', () => {
    function validate(def: Def, value: unknown, data: EmployeeGridRow = row()): string[] | null {
      const fn = (def.cellEditorParams as {
        getValidationErrors: (p: IErrorValidationParams<EmployeeGridRow>) => string[] | null;
      }).getValidationErrors;
      return fn({ value, cellEditorParams: { data } } as unknown as IErrorValidationParams<EmployeeGridRow>);
    }

    it('rejects a formula-leading preferredName and reports it to onValidation', () => {
      const onValidation = vi.fn();
      const def = byId(buildEmployeeColumnDefs(['editor'], { onValidation }), 'preferredName');
      const errors = validate(def, '=SUM(A1)');
      expect(errors?.[0]).toMatch(/formula/i);
      expect(onValidation).toHaveBeenLastCalledWith(errors?.[0]);
      expect(validate(def, 'Al')).toBeNull();
      expect(onValidation).toHaveBeenLastCalledWith(null);
    });

    it('rejects a 101-character preferredName', () => {
      const def = byId(buildEmployeeColumnDefs(['editor']), 'preferredName');
      expect(validate(def, 'a'.repeat(100))).toBeNull();
      expect(validate(def, 'a'.repeat(101))?.[0]).toMatch(/at most 100/);
    });

    it('validates nextReviewDate against the row hire date', () => {
      const def = byId(buildEmployeeColumnDefs(['editor']), 'nextReviewDate');
      expect(validate(def, '2020-05-09', row({ hireDate: '2020-05-10' }))?.[0]).toMatch(/hire date/);
      expect(validate(def, '2020-05-10', row({ hireDate: '2020-05-10' }))).toBeNull();
    });
  });
});
