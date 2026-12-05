import type { Routes } from '@angular/router';
import { requireAction } from './core/auth/require-action.guard';

/**
 * Lazy routes (ARCHITECTURE.md §11.1). Guards are cosmetic; the API and SWA route rules enforce access.
 * `runGuardsAndResolvers: 'always'` lets the dev role switcher re-check access on the current page.
 */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'employees' },
  {
    path: 'employees',
    title: 'Employees',
    canActivate: [requireAction('grid.view')],
    runGuardsAndResolvers: 'always',
    loadComponent: () => import('./features/employees/employees-page').then((m) => m.EmployeesPage),
  },
  {
    path: 'uploads',
    title: 'Uploads',
    canActivate: [requireAction('upload.manage')],
    runGuardsAndResolvers: 'always',
    loadComponent: () => import('./features/uploads/uploads-page').then((m) => m.UploadsPage),
  },
  {
    path: 'reports',
    title: 'Reports',
    canActivate: [requireAction('report.nonSalary')],
    runGuardsAndResolvers: 'always',
    loadComponent: () => import('./features/reports/reports-page').then((m) => m.ReportsPage),
  },
  {
    path: 'admin',
    title: 'Admin',
    canActivate: [requireAction('admin.area')],
    runGuardsAndResolvers: 'always',
    loadComponent: () => import('./features/admin/admin-page').then((m) => m.AdminPage),
  },
  {
    path: 'unauthorized',
    title: 'Not authorized',
    loadComponent: () => import('./features/unauthorized/unauthorized-page').then((m) => m.UnauthorizedPage),
  },
  { path: '**', redirectTo: 'employees' },
];
