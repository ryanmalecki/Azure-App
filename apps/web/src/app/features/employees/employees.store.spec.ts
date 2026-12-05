import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { EmployeeDto, Role } from '@emp/shared';
import { ROLE_PROVIDER, type RoleProvider } from '../../core/auth/role-provider';
import { EMPLOYEE_DATA_SOURCE, type EmployeeDataSource } from './employee-data-source';
import { EmployeesStore } from './employees.store';

const EMPLOYEES: readonly EmployeeDto[] = [
  { employeeId: 'E1', firstName: 'Alpha', lastName: 'Example', salary: 72000, hireDate: '2014-03-17', preferredName: 'Al', nextReviewDate: '2027-03-17' },
  { employeeId: 'E2', firstName: 'Bravo', lastName: 'Placeholder', salary: 88500.5, hireDate: '2016-07-01', preferredName: null, nextReviewDate: null },
];

class TestRoleProvider implements RoleProvider {
  readonly writable = signal<readonly Role[]>(['editor']);
  readonly roles = this.writable.asReadonly();
  readonly displayName = signal('Test user').asReadonly();
}

function setup(role: Role, source?: Partial<EmployeeDataSource>) {
  const roles = new TestRoleProvider();
  roles.writable.set([role]);
  const dataSource: EmployeeDataSource = {
    list: vi.fn(() => Promise.resolve(EMPLOYEES.map((e) => ({ ...e })))),
    saveAppFields: vi.fn(() => Promise.resolve()),
    ...source,
  };
  TestBed.configureTestingModule({
    providers: [EmployeesStore, { provide: ROLE_PROVIDER, useValue: roles }, { provide: EMPLOYEE_DATA_SOURCE, useValue: dataSource }],
  });
  const store = TestBed.inject(EmployeesStore);
  return { store, roles, dataSource };
}

/** Creates the store, lets onInit's load + role effect settle, then returns it. */
async function ready(role: Role, source?: Partial<EmployeeDataSource>) {
  const ctx = setup(role, source);
  TestBed.tick();
  await ctx.store.load();
  TestBed.tick();
  return ctx;
}

const rowOf = (store: InstanceType<typeof EmployeesStore>, id: string) =>
  store.rows().find((r) => r.employeeId === id);

describe('EmployeesStore', () => {
  describe('loading and field projection', () => {
    it('loads rows from the data source', async () => {
      const { store, dataSource } = await ready('viewer');
      expect(dataSource.list).toHaveBeenCalled();
      expect(store.rows().map((r) => r.employeeId)).toEqual(['E1', 'E2']);
      expect(store.loading()).toBe(false);
    });

    it.each(['viewer', 'editor'] as Role[])('%s rows contain no salary key', async (role) => {
      const { store } = await ready(role);
      for (const r of store.rows()) expect(r).not.toHaveProperty('salary');
    });

    it.each(['hr_admin', 'system_admin'] as Role[])('%s rows contain salary', async (role) => {
      const { store } = await ready(role);
      expect(rowOf(store, 'E2')?.salary).toBe(88500.5);
    });

    it('reports a load failure', async () => {
      const { store } = await ready('viewer', { list: () => Promise.reject(new Error('boom')) });
      expect(store.loadError()).toBe('Could not load employees.');
      expect(store.loading()).toBe(false);
    });
  });

  describe('staging edits: permission check', () => {
    it('a Viewer cannot stage an edit', async () => {
      const { store } = await ready('viewer');
      const res = store.stageEdit('E1', 'preferredName', 'Alfie');
      expect(res).toEqual({ ok: false, error: expect.objectContaining({ code: 'forbidden' }) });
      expect(store.hasChanges()).toBe(false);
      expect(rowOf(store, 'E1')?.preferredName).toBe('Al');
    });

    it.each(['editor', 'hr_admin', 'system_admin'] as Role[])('%s cannot stage edits to upload fields', async (role) => {
      const { store } = await ready(role);
      for (const field of ['employeeId', 'firstName', 'lastName', 'salary', 'hireDate']) {
        const res = store.stageEdit('E1', field, field === 'salary' ? 1 : 'X');
        expect(res.ok, field).toBe(false);
        expect(res.ok ? null : res.error.code).toBe('forbidden');
      }
      expect(store.hasChanges()).toBe(false);
    });

    it.each(['isDeleted', 'uploadHash', 'createdBy', 'unknownField', '__proto__'])(
      'System Admin cannot stage edits to non-app field %s',
      async (field) => {
        const { store } = await ready('system_admin');
        expect(store.stageEdit('E1', field, 'x').ok).toBe(false);
        expect(store.hasChanges()).toBe(false);
      },
    );

    it('rejects an edit for an unknown employee', async () => {
      const { store } = await ready('editor');
      const res = store.stageEdit('NOPE', 'preferredName', 'X');
      expect(res.ok ? null : res.error.code).toBe('not_found');
    });
  });

  describe('staging edits: validation', () => {
    it('an Editor stages a valid edit; the row shows it and is flagged dirty', async () => {
      const { store } = await ready('editor');
      expect(store.stageEdit('E1', 'preferredName', '  Alfie  ')).toEqual({ ok: true });
      const r = rowOf(store, 'E1');
      expect(r?.preferredName).toBe('Alfie');
      expect(r?._dirty).toEqual(['preferredName']);
      expect(store.dirtyCellCount()).toBe(1);
      expect(store.hasChanges()).toBe(true);
    });

    it.each([
      ['preferredName', '=SUM(A1)', 'formula_characters'],
      ['preferredName', 'a'.repeat(101), 'too_long'],
      ['preferredName', 'A\u0007B', 'control_characters'],
      ['nextReviewDate', '2014-03-16', 'before_hire_date'],
      ['nextReviewDate', '2027-02-30', 'invalid_date'],
      ['nextReviewDate', '9999-01-01', 'too_far_ahead'],
    ])('rejects invalid %s %j (%s) without staging', async (field, value, code) => {
      const { store } = await ready('editor');
      const res = store.stageEdit('E1', field, value);
      expect(res.ok ? null : res.error.code).toBe(code);
      expect(store.hasChanges()).toBe(false);
    });

    it('validates nextReviewDate against that employee\'s hire date', async () => {
      const { store } = await ready('editor');
      expect(store.stageEdit('E1', 'nextReviewDate', '2014-03-17').ok).toBe(true);
      expect(store.stageEdit('E2', 'nextReviewDate', '2014-03-17').ok).toBe(false);
    });

    it('a blank preferredName stages null', async () => {
      const { store } = await ready('editor');
      expect(store.stageEdit('E1', 'preferredName', '   ').ok).toBe(true);
      expect(rowOf(store, 'E1')?.preferredName).toBeNull();
    });

    it('setting a value back to its saved value clears the draft', async () => {
      const { store } = await ready('editor');
      store.stageEdit('E1', 'preferredName', 'Alfie');
      store.stageEdit('E1', 'preferredName', 'Al');
      expect(store.hasChanges()).toBe(false);
      expect(rowOf(store, 'E1')?._dirty).toEqual([]);
    });

    it('a rejected edit leaves an earlier staged edit intact', async () => {
      const { store } = await ready('editor');
      store.stageEdit('E1', 'preferredName', 'Alfie');
      store.stageEdit('E1', 'preferredName', '=bad');
      expect(rowOf(store, 'E1')?.preferredName).toBe('Alfie');
      expect(store.dirtyCellCount()).toBe(1);
    });
  });

  describe('save and discard', () => {
    it('Save persists drafts to the data source and the baseline, and clears dirty flags', async () => {
      const { store, dataSource } = await ready('editor');
      store.stageEdit('E1', 'preferredName', 'Alfie');
      store.stageEdit('E2', 'nextReviewDate', '2027-01-01');
      const res = await store.save();
      expect(res).toEqual({ ok: true, saved: 2 });
      expect(dataSource.saveAppFields).toHaveBeenCalledWith({
        E1: { preferredName: 'Alfie' },
        E2: { nextReviewDate: '2027-01-01' },
      });
      expect(rowOf(store, 'E1')?.preferredName).toBe('Alfie');
      expect(rowOf(store, 'E1')?._dirty).toEqual([]);
      expect(rowOf(store, 'E2')?.nextReviewDate).toBe('2027-01-01');
      expect(store.hasChanges()).toBe(false);
      expect(store.lastSavedAtUtc()).not.toBeNull();
    });

    it('after Save, re-staging the saved value is a no-op (baseline updated)', async () => {
      const { store } = await ready('editor');
      store.stageEdit('E1', 'preferredName', 'Alfie');
      await store.save();
      store.stageEdit('E1', 'preferredName', 'Alfie');
      expect(store.hasChanges()).toBe(false);
    });

    it('Save re-checks permissions: drafts staged as Editor are not saved once the role is Viewer', async () => {
      const { store, roles, dataSource } = await ready('editor');
      store.stageEdit('E1', 'preferredName', 'Alfie');
      // Change role WITHOUT flushing effects, so the drafts are still present when save() runs.
      roles.writable.set(['viewer']);
      const res = await store.save();
      expect(res.ok ? null : res.error.code).toBe('forbidden');
      expect(dataSource.saveAppFields).not.toHaveBeenCalled();
    });

    it('Save is all-or-nothing if the data source fails', async () => {
      const { store } = await ready('editor', { saveAppFields: () => Promise.reject(new Error('down')) });
      store.stageEdit('E1', 'preferredName', 'Alfie');
      await expect(store.save()).rejects.toThrow('down');
      expect(store.hasChanges()).toBe(true);
    });

    it('Discard drops all drafts and restores saved values', async () => {
      const { store, dataSource } = await ready('editor');
      store.stageEdit('E1', 'preferredName', 'Alfie');
      store.discard();
      expect(store.hasChanges()).toBe(false);
      expect(rowOf(store, 'E1')?.preferredName).toBe('Al');
      expect(dataSource.saveAppFields).not.toHaveBeenCalled();
    });

    it('changing role discards unsaved drafts', async () => {
      const { store, roles } = await ready('hr_admin');
      store.stageEdit('E1', 'preferredName', 'Alfie');
      roles.writable.set(['system_admin']);
      TestBed.tick();
      expect(store.hasChanges()).toBe(false);
      expect(rowOf(store, 'E1')?.preferredName).toBe('Al');
    });
  });
});
