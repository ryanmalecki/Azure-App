import { describe, expect, it } from 'vitest';
import { permissionClassOf, type PermissionClass } from '../rbac/permission-matrix';
import { EMP_V1_HEADER_TO_FIELD, EMP_V1_HEADERS, TEMPLATE_VERSION } from '../uploads/template-emp-v1';
import type { FieldSource, SystemFieldClass } from './field-def';
import {
  EMPLOYEE_GRID_FIELD_KEYS,
  FIELD_REGISTRY,
  getFieldDef,
  HASH_VERSION,
  isInUploadHash,
  UPLOAD_FIELDS,
  UPLOAD_HASH_FIELDS,
} from './registry';

/** §4.4 registry table, transcribed by hand. */
const EXPECTED_REGISTRY: Readonly<
  Record<string, { source: FieldSource; systemClass?: SystemFieldClass; cls: PermissionClass }>
> = {
  employeeId: { source: 'upload', cls: 'upload.internal' },
  firstName: { source: 'upload', cls: 'upload.internal' },
  lastName: { source: 'upload', cls: 'upload.internal' },
  salary: { source: 'upload', cls: 'upload.confidential' },
  hireDate: { source: 'upload', cls: 'upload.internal' },
  preferredName: { source: 'app', cls: 'app.internal' },
  nextReviewDate: { source: 'app', cls: 'app.internal' },
  createdAtUtc: { source: 'system', systemClass: 'audit', cls: 'system.audit' },
  createdBy: { source: 'system', systemClass: 'audit', cls: 'system.audit' },
  updatedAtUtc: { source: 'system', systemClass: 'audit', cls: 'system.audit' },
  updatedBy: { source: 'system', systemClass: 'audit', cls: 'system.audit' },
  isDeleted: { source: 'system', systemClass: 'lifecycle', cls: 'system.lifecycle' },
  deletionSource: { source: 'system', systemClass: 'lifecycle', cls: 'system.lifecycle' },
  deletedAtUtc: { source: 'system', systemClass: 'lifecycle', cls: 'system.lifecycle' },
  deletedByUploadBatchId: { source: 'system', systemClass: 'lifecycle', cls: 'system.lifecycle' },
  lastUploadBatchId: { source: 'system', systemClass: 'lifecycle', cls: 'system.lifecycle' },
  uploadHash: { source: 'system', systemClass: 'secret', cls: 'system.secret' },
};

/** §4.5.4 template EMP-v1: exact headers, in template order, and the field each maps to. */
const EXPECTED_EMP_V1: readonly (readonly [header: string, field: string])[] = [
  ['EmployeeId', 'employeeId'],
  ['FirstName', 'firstName'],
  ['LastName', 'lastName'],
  ['Salary', 'salary'],
  ['HireDate', 'hireDate'],
];

describe('Field Registry rules (§4.4)', () => {
  it('keys are unique', () => {
    const keys = FIELD_REGISTRY.map((f) => f.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('getFieldDef finds every entry by key', () => {
    for (const f of FIELD_REGISTRY) expect(getFieldDef(f.key)).toBe(f);
  });

  it('matches the §4.4 registry table (source, systemClass, permission class)', () => {
    expect(FIELD_REGISTRY.map((f) => f.key).sort()).toEqual(Object.keys(EXPECTED_REGISTRY).sort());
    for (const f of FIELD_REGISTRY) {
      const exp = EXPECTED_REGISTRY[f.key];
      expect(f.source, f.key).toBe(exp?.source);
      expect(f.systemClass, f.key).toBe(exp?.systemClass);
      expect(permissionClassOf(f), f.key).toBe(exp?.cls);
    }
  });

  it('every entry declares a valid sensitivity and source', () => {
    for (const f of FIELD_REGISTRY) {
      expect(['internal', 'confidential'], f.key).toContain(f.sensitivity);
      expect(['upload', 'app', 'system'], f.key).toContain(f.source);
    }
  });

  it('every system field declares a systemClass; non-system fields do not', () => {
    for (const f of FIELD_REGISTRY) {
      if (f.source === 'system') expect(['audit', 'lifecycle', 'secret'], f.key).toContain(f.systemClass);
      else expect(f.systemClass, f.key).toBeUndefined();
    }
  });

  it('every registry entry resolves to a permission class (nothing unclassified ships)', () => {
    for (const f of FIELD_REGISTRY) expect(permissionClassOf(f), f.key).toBeDefined();
  });

  it('hash flags appear only on upload fields', () => {
    for (const f of FIELD_REGISTRY) {
      if (f.source !== 'upload') {
        expect(f.includeInUploadHash, f.key).not.toBe(true);
        expect(isInUploadHash(f), f.key).toBe(false);
      }
    }
  });

  it('all upload fields are in the hash (Q33)', () => {
    for (const f of UPLOAD_FIELDS) expect(isInUploadHash(f), f.key).toBe(true);
  });

  it('templateHeader appears on every upload field and only on upload fields', () => {
    for (const f of FIELD_REGISTRY) {
      if (f.source === 'upload') expect(f.templateHeader, f.key).toMatch(/\S/);
      else expect(f.templateHeader, f.key).toBeUndefined();
    }
  });

  it('every upload field is required in the upload (EMP-v1 "Required: Yes")', () => {
    for (const f of UPLOAD_FIELDS) expect(f.requiredInUpload, f.key).toBe(true);
  });

  it('salary is a 2-decimal confidential field; employeeId is case-insensitive', () => {
    const salary = getFieldDef('salary');
    expect(salary?.dataType).toBe('decimal');
    expect(salary?.scale).toBe(2);
    expect(salary?.sensitivity).toBe('confidential');
    expect(getFieldDef('employeeId')?.caseInsensitive).toBe(true);
  });

  it('uploadHash is the only secret field and is confidential', () => {
    const secrets = FIELD_REGISTRY.filter((f) => f.systemClass === 'secret').map((f) => f.key);
    expect(secrets).toEqual(['uploadHash']);
    expect(getFieldDef('uploadHash')?.sensitivity).toBe('confidential');
  });

  it('grid columns are registry fields and never system fields', () => {
    for (const key of EMPLOYEE_GRID_FIELD_KEYS) {
      const f = getFieldDef(key);
      expect(f, key).toBeDefined();
      expect(f?.source, key).not.toBe('system');
    }
  });
});

describe('template EMP-v1 (§4.5.4)', () => {
  it('upload fields carry exactly the EMP-v1 headers', () => {
    expect(UPLOAD_FIELDS.map((f) => [f.templateHeader, f.key])).toEqual(EXPECTED_EMP_V1);
  });

  it('EMP_V1_HEADERS and the header map agree with the template', () => {
    expect(EMP_V1_HEADERS).toEqual(EXPECTED_EMP_V1.map(([h]) => h));
    expect(EMP_V1_HEADER_TO_FIELD).toEqual(Object.fromEntries(EXPECTED_EMP_V1));
  });

  it('changing template headers requires bumping TEMPLATE_VERSION (update both together)', () => {
    // If this fails because headers changed, bump TEMPLATE_VERSION (EMP-v2) and update EXPECTED_EMP_V1.
    expect(TEMPLATE_VERSION).toBe('EMP-v1');
    expect(EMP_V1_HEADERS).toEqual(['EmployeeId', 'FirstName', 'LastName', 'Salary', 'HireDate']);
  });
});

describe('upload hash field set (§4.5.5)', () => {
  it('hash fields are sorted byte-wise by key', () => {
    const keys = UPLOAD_HASH_FIELDS.map((f) => f.key);
    expect(keys).toEqual([...keys].sort());
  });

  it('changing hash fields requires bumping HASH_VERSION (update both together)', () => {
    // If this fails because the field set changed, bump HASH_VERSION and update this expectation.
    expect(HASH_VERSION).toBe(1);
    expect(UPLOAD_HASH_FIELDS.map((f) => f.key)).toEqual(['employeeId', 'firstName', 'hireDate', 'lastName', 'salary']);
    expect(UPLOAD_HASH_FIELDS.map((f) => f.scale ?? null)).toEqual([null, null, null, null, 2]);
  });
});
