import {
  CellStyleModule,
  ClientSideRowModelModule,
  ColumnAutoSizeModule,
  CsvExportModule,
  DateEditorModule,
  DateFilterModule,
  NumberFilterModule,
  RenderApiModule,
  TextEditorModule,
  TextFilterModule,
  TooltipModule,
  type Module,
} from 'ag-grid-community';
import { environment } from '../../../environments/environment';

/**
 * AG Grid Community modules used by the employee grid. Registered per grid (not globally) and kept
 * minimal to limit bundle size. Dev builds add ValidationModule for diagnostics.
 */
export const EMPLOYEE_GRID_MODULES: Module[] = [
  ClientSideRowModelModule,
  TextEditorModule,
  DateEditorModule,
  TextFilterModule,
  NumberFilterModule,
  DateFilterModule,
  CsvExportModule,
  TooltipModule,
  CellStyleModule,
  ColumnAutoSizeModule,
  RenderApiModule,
  ...environment.agGridDevModules,
];
