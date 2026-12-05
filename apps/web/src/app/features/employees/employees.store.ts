import { computed, effect, inject, untracked } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';
import {
  APP_FIELD_KEYS,
  projectReadableFields,
  validateAppField,
  type AppFieldKey,
  type EmployeeDto,
  type ValidationError,
} from '@emp/shared';
import { SessionStore } from '../../core/auth/session.store';
import { EMPLOYEE_DATA_SOURCE } from './employee-data-source';
import type { DraftEdits, EmployeeGridRow } from './employee.model';

export type EditResult = { readonly ok: true } | { readonly ok: false; readonly error: ValidationError };

interface EmployeesState {
  /** Last saved values (stand-in for server state). */
  readonly baseline: readonly EmployeeDto[];
  /** Unsaved app-field edits. */
  readonly drafts: DraftEdits;
  readonly loading: boolean;
  readonly loadError: string | null;
  readonly lastSavedAtUtc: string | null;
}

const initialState: EmployeesState = {
  baseline: [],
  drafts: {},
  loading: false,
  loadError: null,
  lastSavedAtUtc: null,
};

function isAppFieldKey(key: string): key is AppFieldKey {
  return (APP_FIELD_KEYS as readonly string[]).includes(key);
}

/**
 * Employees grid state. The grid runs with `readOnlyEdit`, so this store is the single source of
 * truth: every edit is validated (shared validators) and permission-checked (shared `canWrite`) here
 * before it is staged, and again before it is saved.
 */
export const EmployeesStore = signalStore(
  withState(initialState),
  withProps(() => ({
    _session: inject(SessionStore),
    _source: inject(EMPLOYEE_DATA_SOURCE),
  })),
  withComputed(({ baseline, drafts, _session }) => ({
    /** Rows for the grid: drafts merged in, then projected to the fields the current roles may read. */
    rows: computed<EmployeeGridRow[]>(() => {
      const roles = _session.roles();
      const d = drafts();
      return baseline().map((emp) => {
        const draft = d[emp.employeeId] ?? {};
        const merged: EmployeeDto = { ...emp, ...draft };
        const visible = projectReadableFields(roles, merged);
        return {
          ...visible,
          employeeId: emp.employeeId,
          _dirty: Object.keys(draft).filter(isAppFieldKey),
        };
      });
    }),
    dirtyCellCount: computed(() =>
      Object.values(drafts()).reduce((n, fields) => n + Object.keys(fields).length, 0),
    ),
  })),
  withComputed(({ dirtyCellCount }) => ({
    hasChanges: computed(() => dirtyCellCount() > 0),
  })),
  withMethods((store) => {
    const findBaseline = (id: string): EmployeeDto | undefined =>
      store.baseline().find((e) => e.employeeId === id);

    const check = (id: string, field: string, raw: unknown): EditResult & { value?: string | null } => {
      if (!isAppFieldKey(field) || !store._session.canWrite(field)) {
        return { ok: false, error: { code: 'forbidden', message: 'You are not allowed to edit this field.' } };
      }
      const emp = findBaseline(id);
      if (!emp) return { ok: false, error: { code: 'not_found', message: 'Employee not found.' } };
      const result = validateAppField(field, raw, { hireDate: emp.hireDate ?? null });
      return result.ok ? { ok: true, value: result.value } : { ok: false, error: result.error };
    };

    return {
      async load(): Promise<void> {
        patchState(store, { loading: true, loadError: null });
        try {
          const employees = await store._source.list();
          patchState(store, { baseline: employees, drafts: {}, loading: false });
        } catch {
          patchState(store, { loading: false, loadError: 'Could not load employees.' });
        }
      },

      /** Validates and stages an app-field edit. Setting a value back to its saved value clears the draft. */
      stageEdit(employeeId: string, field: string, raw: unknown): EditResult {
        const res = check(employeeId, field, raw);
        if (!res.ok) return res;
        const key = field as AppFieldKey;
        const saved = findBaseline(employeeId)?.[key] ?? null;
        const current = { ...(store.drafts()[employeeId] ?? {}) };
        if ((res.value ?? null) === saved) delete current[key];
        else current[key] = res.value ?? null;

        const drafts = { ...store.drafts() };
        if (Object.keys(current).length === 0) delete drafts[employeeId];
        else drafts[employeeId] = current;
        patchState(store, { drafts });
        return { ok: true };
      },

      /**
       * Commits drafts. Phase 2: in-memory only. Every draft is re-checked against the current role and
       * validators first; if any fails, nothing is saved (all-or-nothing, like the Phase 7 API).
       */
      async save(): Promise<EditResult & { saved?: number }> {
        const drafts = store.drafts();
        for (const [id, fields] of Object.entries(drafts)) {
          for (const [field, value] of Object.entries(fields)) {
            const res = check(id, field, value);
            if (!res.ok) return res;
          }
        }
        await store._source.saveAppFields(drafts);
        const baseline = store.baseline().map((e) => (drafts[e.employeeId] ? { ...e, ...drafts[e.employeeId] } : e));
        const saved = store.dirtyCellCount();
        patchState(store, { baseline, drafts: {}, lastSavedAtUtc: new Date().toISOString() });
        return { ok: true, saved };
      },

      discard(): void {
        patchState(store, { drafts: {} });
      },
    };
  }),
  withHooks({
    onInit(store) {
      void store.load();
      // Unsaved edits belong to the role that made them: drop them when the role changes.
      effect(() => {
        store._session.roles();
        untracked(() => store.discard());
      });
    },
  }),
);
