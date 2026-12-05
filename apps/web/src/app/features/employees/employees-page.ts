import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { AgGridAngular } from 'ag-grid-angular';
import {
  themeQuartz,
  type CellEditRequestEvent,
  type ColDef,
  type GetRowIdParams,
  type GridApi,
  type GridReadyEvent,
  type ProcessCellForExportParams,
} from 'ag-grid-community';
import { APP_FIELD_KEYS, escapeCsvFormula, getFieldDef, todayIsoUtc } from '@emp/shared';
import { SessionStore } from '../../core/auth/session.store';
import { buildEmployeeColumnDefs } from './employee-column-defs';
import { EMPLOYEE_GRID_MODULES } from './employee-grid-modules';
import type { EmployeeGridRow } from './employee.model';
import { EmployeesStore } from './employees.store';

interface Notice {
  readonly kind: 'error' | 'info';
  readonly text: string;
}

@Component({
  selector: 'app-employees-page',
  imports: [AgGridAngular],
  providers: [EmployeesStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './employees-page.html',
  styleUrl: './employees-page.scss',
})
export class EmployeesPage {
  protected readonly store = inject(EmployeesStore);
  protected readonly session = inject(SessionStore);

  protected readonly modules = EMPLOYEE_GRID_MODULES;
  protected readonly theme = themeQuartz;
  protected readonly columnDefs = computed(() =>
    buildEmployeeColumnDefs(this.session.roles(), {
      onValidation: (message) => this.editError.set(message),
    }),
  );
  protected readonly defaultColDef: ColDef<EmployeeGridRow> = {
    sortable: true,
    filter: true,
    resizable: true,
    minWidth: 110,
    flex: 1,
  };
  protected readonly canExport = computed(() => this.session.can('export.visibleColumns'));
  protected readonly canEditAny = computed(() => APP_FIELD_KEYS.some((k) => this.session.canWrite(k)));
  protected readonly notice = signal<Notice | null>(null);
  /** Live validation message for the cell being edited (the editor also shows it natively). */
  protected readonly editError = signal<string | null>(null);

  private gridApi: GridApi<EmployeeGridRow> | null = null;

  constructor() {
    // Dirty flags can change without the cell value changing (Save/Discard), so force-refresh styles.
    effect(() => {
      this.store.rows();
      this.gridApi?.refreshCells({ force: true, columns: [...APP_FIELD_KEYS] });
    });
  }

  protected readonly getRowId = (p: GetRowIdParams<EmployeeGridRow>): string => p.data.employeeId;

  protected onGridReady(event: GridReadyEvent<EmployeeGridRow>): void {
    this.gridApi = event.api;
  }

  protected onCellEditingStopped(): void {
    this.editError.set(null);
  }

  /** `readOnlyEdit`: the grid never mutates rows; the store validates and stages the edit. */
  protected onCellEditRequest(event: CellEditRequestEvent<EmployeeGridRow>): void {
    const field = event.colDef.field;
    const id = event.data?.employeeId;
    if (!field || !id) return;
    const result = this.store.stageEdit(id, field, event.newValue);
    const label = getFieldDef(field)?.label ?? field;
    this.notice.set(
      result.ok ? null : { kind: 'error', text: `${label} for ${id} was not changed: ${result.error.message}` },
    );
  }

  protected async save(): Promise<void> {
    this.gridApi?.stopEditing();
    const result = await this.store.save();
    this.notice.set(
      result.ok
        ? { kind: 'info', text: `Saved ${result.saved ?? 0} change(s) (in memory only until the API exists).` }
        : { kind: 'error', text: `Nothing was saved: ${result.error.message}` },
    );
  }

  protected discard(): void {
    this.gridApi?.stopEditing(true);
    this.store.discard();
    this.notice.set({ kind: 'info', text: 'Unsaved changes discarded.' });
  }

  /** Exports displayed columns and filtered rows, neutralising formula injection in text cells. */
  protected exportCsv(): void {
    this.gridApi?.exportDataAsCsv({
      fileName: `employees-${todayIsoUtc()}.csv`,
      processCellCallback: (p: ProcessCellForExportParams<EmployeeGridRow>) => {
        const value = escapeCsvFormula(p.value);
        return value === null || value === undefined ? '' : String(value);
      },
    });
  }
}
