import { describe, expect, it } from 'vitest';
import { FIELD_REGISTRY, UPLOAD_FIELDS } from '../fields/registry';
import { can, canRead, canWrite, fieldAccess, projectReadableFields } from './can';
import { ACTION_PERMISSIONS, FIELD_PERMISSION_MATRIX, type Action, type FieldAccess } from './permission-matrix';
import { isRole, KNOWN_ROLES, type Role } from './roles';

/*
 * EXPECTED values below are transcribed by hand from ARCHITECTURE.md §8.3 (field permissions) and
 * §8.4 (actions). They are deliberately NOT derived from FIELD_PERMISSION_MATRIX / ACTION_PERMISSIONS,
 * so a change to the code matrix that contradicts the architecture fails these tests.
 *
 * Legend: 'read' = R, 'write' = RW, 'none' = hidden. Upload "U" (change via upload) is the
 * `upload.manage` action, never a field write, so upload fields are 'read' at most.
 */
type Row = Readonly<Record<Role, FieldAccess>>;
const R_ALL: Row = { viewer: 'read', editor: 'read', hr_admin: 'read', system_admin: 'read' };
const HS_READ: Row = { viewer: 'none', editor: 'none', hr_admin: 'read', system_admin: 'read' };
const APP_INTERNAL: Row = { viewer: 'read', editor: 'write', hr_admin: 'write', system_admin: 'write' };
const NOBODY: Row = { viewer: 'none', editor: 'none', hr_admin: 'none', system_admin: 'none' };

const EXPECTED_FIELD_ACCESS: Readonly<Record<string, Row>> = {
  // upload.internal: R for all; H/S change via upload only.
  employeeId: R_ALL,
  firstName: R_ALL,
  lastName: R_ALL,
  hireDate: R_ALL,
  // upload.confidential: hidden for V/E.
  salary: HS_READ,
  // app.internal
  preferredName: APP_INTERNAL,
  nextReviewDate: APP_INTERNAL,
  // system.audit
  createdAtUtc: R_ALL,
  createdBy: R_ALL,
  updatedAtUtc: R_ALL,
  updatedBy: R_ALL,
  // system.lifecycle
  isDeleted: HS_READ,
  deletionSource: HS_READ,
  deletedAtUtc: HS_READ,
  deletedByUploadBatchId: HS_READ,
  lastUploadBatchId: HS_READ,
  // system.secret: never exposed.
  uploadHash: NOBODY,
};

/** §8.4, one row per Action. */
const EXPECTED_ACTIONS: Readonly<Record<Action, readonly Role[]>> = {
  'grid.view': ['viewer', 'editor', 'hr_admin', 'system_admin'],
  'employee.editAppFields': ['editor', 'hr_admin', 'system_admin'],
  'employee.deleteRestore': ['hr_admin', 'system_admin'],
  'upload.manage': ['hr_admin', 'system_admin'],
  'export.visibleColumns': ['viewer', 'editor', 'hr_admin', 'system_admin'],
  'report.nonSalary': ['viewer', 'editor', 'hr_admin', 'system_admin'],
  'report.salaryHistory': ['hr_admin', 'system_admin'],
  'report.uploads': ['hr_admin', 'system_admin'],
  'audit.access': ['hr_admin', 'system_admin'],
  'admin.area': ['system_admin'],
  'admin.manageRoles': ['system_admin'],
};

const ROLES: readonly Role[] = ['viewer', 'editor', 'hr_admin', 'system_admin'];

/** Every non-empty combination of roles (15), for union tests. */
function allRoleCombinations(): Role[][] {
  const out: Role[][] = [];
  for (let mask = 1; mask < 1 << ROLES.length; mask++) {
    out.push(ROLES.filter((_, i) => mask & (1 << i)));
  }
  return out;
}

const RANK: Readonly<Record<FieldAccess, number>> = { none: 0, read: 1, write: 2 };
function expectedUnion(fieldKey: string, roles: readonly Role[]): FieldAccess {
  const row = EXPECTED_FIELD_ACCESS[fieldKey];
  if (!row) return 'none';
  return roles.reduce<FieldAccess>((best, r) => (RANK[row[r]] > RANK[best] ? row[r] : best), 'none');
}

describe('roles', () => {
  it('defines exactly the four §8.2 roles', () => {
    expect([...KNOWN_ROLES].sort()).toEqual([...ROLES].sort());
  });

  it.each(['VIEWER', 'Viewer', 'admin', 'superuser', '', ' viewer', 'toString', 'constructor', '__proto__'])(
    'isRole rejects %j',
    (value) => {
      expect(isRole(value)).toBe(false);
    },
  );

  it.each([null, undefined, 1, {}, ['viewer']])('isRole rejects non-string %j', (value) => {
    expect(isRole(value)).toBe(false);
  });
});

describe('field access: role x field (§8.3)', () => {
  it('the EXPECTED table covers every registry field and nothing else', () => {
    expect(Object.keys(EXPECTED_FIELD_ACCESS).sort()).toEqual(FIELD_REGISTRY.map((f) => f.key).sort());
  });

  const cases = Object.entries(EXPECTED_FIELD_ACCESS).flatMap(([field, row]) =>
    ROLES.map((role) => ({ role, field, expected: row[role] })),
  );

  it.each(cases)('$role on $field -> $expected', ({ role, field, expected }) => {
    expect(fieldAccess([role], field)).toBe(expected);
    expect(canRead([role], field)).toBe(expected !== 'none');
    expect(canWrite([role], field)).toBe(expected === 'write');
  });
});

describe('upload-sourced fields are never writable (§8.1 rule 4)', () => {
  it('the registry has the five EMP-v1 upload fields', () => {
    expect(UPLOAD_FIELDS.map((f) => f.key).sort()).toEqual(
      ['employeeId', 'firstName', 'hireDate', 'lastName', 'salary'],
    );
  });

  const cases = UPLOAD_FIELDS.flatMap((f) => allRoleCombinations().map((roles) => ({ field: f.key, roles })));

  it.each(cases)('canWrite($roles, $field) is false', ({ field, roles }) => {
    expect(canWrite(roles, field)).toBe(false);
    expect(fieldAccess(roles, field)).not.toBe('write');
  });
});

describe('multiple roles are a union (Q22)', () => {
  const cases = allRoleCombinations().flatMap((roles) =>
    FIELD_REGISTRY.map((f) => ({ roles, field: f.key, expected: expectedUnion(f.key, roles) })),
  );

  it.each(cases)('$roles on $field -> $expected', ({ roles, field, expected }) => {
    expect(fieldAccess(roles, field)).toBe(expected);
  });

  it('viewer + editor can write app fields (best of the two)', () => {
    expect(canWrite(['viewer', 'editor'], 'preferredName')).toBe(true);
  });

  it('viewer + hr_admin reads salary and lifecycle fields, but cannot write salary', () => {
    expect(canRead(['viewer', 'hr_admin'], 'salary')).toBe(true);
    expect(canRead(['viewer', 'hr_admin'], 'isDeleted')).toBe(true);
    expect(canWrite(['viewer', 'hr_admin'], 'salary')).toBe(false);
  });

  it('role order does not matter', () => {
    expect(fieldAccess(['hr_admin', 'viewer'], 'salary')).toBe(fieldAccess(['viewer', 'hr_admin'], 'salary'));
    expect(fieldAccess(['editor', 'viewer'], 'preferredName')).toBe('write');
  });

  it('all four roles together still cannot see uploadHash', () => {
    expect(fieldAccess([...ROLES], 'uploadHash')).toBe('none');
  });

  it('duplicate roles are harmless', () => {
    expect(fieldAccess(['viewer', 'viewer'], 'salary')).toBe('none');
  });
});

describe('deny by default', () => {
  it.each(['ssn', 'Salary', 'SALARY', 'salary ', '', 'constructor', '__proto__', 'toString', 'hasOwnProperty'])(
    'unknown field %j -> none for every role combination',
    (field) => {
      for (const roles of allRoleCombinations()) {
        expect(fieldAccess(roles, field)).toBe('none');
      }
    },
  );

  it('no roles -> none on every field', () => {
    for (const f of FIELD_REGISTRY) expect(fieldAccess([], f.key)).toBe('none');
  });

  it.each([['superuser'], ['HR_ADMIN'], ['System Admin'], ['admin'], ['constructor'], ['__proto__'], ['']])(
    'unknown role %j -> none on every field',
    (role) => {
      for (const f of FIELD_REGISTRY) expect(fieldAccess([role], f.key)).toBe('none');
    },
  );

  it('an unknown role adds nothing to a known role', () => {
    for (const f of FIELD_REGISTRY) {
      expect(fieldAccess(['viewer', 'superuser', 'HR_ADMIN'], f.key)).toBe(EXPECTED_FIELD_ACCESS[f.key]?.viewer);
    }
  });
});

describe('privilege escalation attempts', () => {
  it('a Viewer cannot write any field', () => {
    for (const f of FIELD_REGISTRY) expect(canWrite(['viewer'], f.key)).toBe(false);
  });

  it('an Editor cannot read salary, lifecycle or secret fields by any spelling', () => {
    for (const key of ['salary', 'isDeleted', 'deletedByUploadBatchId', 'uploadHash']) {
      expect(canRead(['editor'], key)).toBe(false);
    }
  });

  it('a forged role string (wrong case / whitespace / label) grants nothing', () => {
    for (const forged of ['System_Admin', ' system_admin', 'system_admin ', 'System Admin', 'HR Admin']) {
      expect(canRead([forged], 'salary')).toBe(false);
      expect(can([forged], 'admin.manageRoles')).toBe(false);
    }
  });
});

describe('can(): action x role (§8.4)', () => {
  it('ACTION_PERMISSIONS defines exactly the §8.4 actions', () => {
    expect(Object.keys(ACTION_PERMISSIONS).sort()).toEqual(Object.keys(EXPECTED_ACTIONS).sort());
  });

  const cases = (Object.entries(EXPECTED_ACTIONS) as [Action, readonly Role[]][]).flatMap(([action, allowed]) =>
    ROLES.map((role) => ({ action, role, expected: allowed.includes(role) })),
  );

  it.each(cases)('$role may $action -> $expected', ({ action, role, expected }) => {
    expect(can([role], action)).toBe(expected);
  });

  it('union: viewer + system_admin may manage roles', () => {
    expect(can(['viewer', 'system_admin'], 'admin.manageRoles')).toBe(true);
  });

  it('no roles / unknown roles may do nothing', () => {
    for (const action of Object.keys(EXPECTED_ACTIONS) as Action[]) {
      expect(can([], action)).toBe(false);
      expect(can(['superuser', 'HR_ADMIN'], action)).toBe(false);
    }
  });

  it.each(['bogus.action', 'constructor', '__proto__', 'toString', ''])(
    'an unknown action %j is denied (not thrown) even for system_admin',
    (action) => {
      expect(can([...ROLES], action as Action)).toBe(false);
    },
  );
});

describe('FIELD_PERMISSION_MATRIX future classes (§8.3 "future" rows)', () => {
  it('app.confidential: hidden for V/E, RW for H/S', () => {
    expect(FIELD_PERMISSION_MATRIX['app.confidential']).toEqual({
      viewer: 'none',
      editor: 'none',
      hr_admin: 'write',
      system_admin: 'write',
    });
  });

  it('upload classes never grant write in the matrix itself', () => {
    for (const cls of ['upload.internal', 'upload.confidential'] as const) {
      for (const role of ROLES) expect(FIELD_PERMISSION_MATRIX[cls][role]).not.toBe('write');
    }
  });

  it('system classes never grant write', () => {
    for (const cls of ['system.audit', 'system.lifecycle', 'system.secret'] as const) {
      for (const role of ROLES) expect(FIELD_PERMISSION_MATRIX[cls][role]).not.toBe('write');
    }
  });
});

describe('projectReadableFields', () => {
  const FULL_RECORD = {
    employeeId: 'SYN-1',
    firstName: 'Alpha',
    lastName: 'Example',
    salary: 72000,
    hireDate: '2014-03-17',
    preferredName: 'Al',
    nextReviewDate: '2027-03-17',
    createdAtUtc: '2026-01-01T00:00:00Z',
    createdBy: 'u1',
    updatedAtUtc: '2026-01-02T00:00:00Z',
    updatedBy: 'u2',
    isDeleted: false,
    deletionSource: null,
    deletedAtUtc: null,
    deletedByUploadBatchId: null,
    lastUploadBatchId: 'B-1',
    uploadHash: 'deadbeef',
    // Not in the registry: must always be dropped.
    ssn: '000-00-0000',
    version: 'etag-1',
  };

  const VE_KEYS = [
    'employeeId', 'firstName', 'lastName', 'hireDate', 'preferredName', 'nextReviewDate',
    'createdAtUtc', 'createdBy', 'updatedAtUtc', 'updatedBy',
  ].sort();
  const HS_KEYS = [
    ...VE_KEYS, 'salary', 'isDeleted', 'deletionSource', 'deletedAtUtc', 'deletedByUploadBatchId', 'lastUploadBatchId',
  ].sort();

  it.each([
    { role: 'viewer' as Role, keys: VE_KEYS },
    { role: 'editor' as Role, keys: VE_KEYS },
    { role: 'hr_admin' as Role, keys: HS_KEYS },
    { role: 'system_admin' as Role, keys: HS_KEYS },
  ])('$role receives exactly the readable keys', ({ role, keys }) => {
    expect(Object.keys(projectReadableFields([role], FULL_RECORD)).sort()).toEqual(keys);
  });

  it('strips salary for Viewer and Editor', () => {
    expect(projectReadableFields(['viewer'], FULL_RECORD)).not.toHaveProperty('salary');
    expect(projectReadableFields(['editor'], FULL_RECORD)).not.toHaveProperty('salary');
  });

  it('never projects the secret uploadHash or unknown keys, even for all roles', () => {
    const out = projectReadableFields([...ROLES], FULL_RECORD);
    expect(out).not.toHaveProperty('uploadHash');
    expect(out).not.toHaveProperty('ssn');
    expect(out).not.toHaveProperty('version');
  });

  it('strips lifecycle fields for Viewer and Editor', () => {
    for (const role of ['viewer', 'editor'] as Role[]) {
      const out = projectReadableFields([role], FULL_RECORD);
      for (const key of ['isDeleted', 'deletionSource', 'deletedAtUtc', 'deletedByUploadBatchId', 'lastUploadBatchId']) {
        expect(out).not.toHaveProperty(key);
      }
    }
  });

  it('keeps values unchanged and returns a new object', () => {
    const out = projectReadableFields(['hr_admin'], FULL_RECORD);
    expect(out).not.toBe(FULL_RECORD);
    expect(out.salary).toBe(72000);
    expect(out.deletionSource).toBeNull();
  });

  it('returns an empty object for no roles or unknown roles', () => {
    expect(projectReadableFields([], FULL_RECORD)).toEqual({});
    expect(projectReadableFields(['superuser'], FULL_RECORD)).toEqual({});
  });
});
