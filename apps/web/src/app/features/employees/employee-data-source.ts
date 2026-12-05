import { InjectionToken } from '@angular/core';
import type { AppFieldKey, EmployeeDto } from '@emp/shared';
import { SYNTHETIC_EMPLOYEES } from './synthetic-employees';

/**
 * Employee data source. Hardcoded synthetic data for Phases 2 to 6 (§11.4); an HTTP implementation
 * against `/api/employees` replaces it in Phase 7 via this token.
 */
export interface EmployeeDataSource {
  list(): Promise<readonly EmployeeDto[]>;
  /** Persists app-field changes. The in-memory source simply accepts them. */
  saveAppFields(changes: Readonly<Record<string, Partial<Record<AppFieldKey, string | null>>>>): Promise<void>;
}

export class InMemoryEmployeeDataSource implements EmployeeDataSource {
  list(): Promise<readonly EmployeeDto[]> {
    return Promise.resolve(SYNTHETIC_EMPLOYEES.map((e) => ({ ...e })));
  }

  saveAppFields(): Promise<void> {
    return Promise.resolve();
  }
}

export const EMPLOYEE_DATA_SOURCE = new InjectionToken<EmployeeDataSource>('EMPLOYEE_DATA_SOURCE', {
  providedIn: 'root',
  factory: () => new InMemoryEmployeeDataSource(),
});
