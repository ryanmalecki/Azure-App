import { describe, expect, it, vi } from 'vitest';
import type { FieldDef } from '../fields/field-def';
import { can, canRead, canWrite, fieldAccess, projectReadableFields } from './can';
import { permissionClassOf } from './permission-matrix';
import type { Role } from './roles';

/*
 * Test-only FieldDefs that do not exist in the real registry. They are injected by mocking
 * `getFieldDef`, so `fieldAccess` (which looks fields up by key) sees them exactly as it would see a
 * future registry entry. This proves the §8.1 rule 2 / §4.4 "unclassified -> denied" behaviour and the
 * §8.3 "future field" rows without changing production code.
 */
const TEST_FIELDS: Readonly<Record<string, FieldDef>> = {
  // A system field that forgot its systemClass: must be denied to everyone.
  testSystemNoClass: {
    key: 'testSystemNoClass', label: 'T', dataType: 'string', sensitivity: 'internal', source: 'system', validators: [],
  },
  // Same, but marked confidential: sensitivity must not rescue a system field.
  testSystemNoClassConfidential: {
    key: 'testSystemNoClassConfidential', label: 'T', dataType: 'string', sensitivity: 'confidential', source: 'system', validators: [],
  },
  // An unknown source (e.g. a typo that slipped past types via JSON config).
  testUnknownSource: {
    key: 'testUnknownSource', label: 'T', dataType: 'string', sensitivity: 'internal', source: 'external' as never, validators: [],
  },
  // Future fields per §8.3.
  testAppConfidential: {
    key: 'testAppConfidential', label: 'T', dataType: 'string', sensitivity: 'confidential', source: 'app', validators: [],
  },
  testUploadConfidential: {
    key: 'testUploadConfidential', label: 'T', dataType: 'decimal', sensitivity: 'confidential', source: 'upload', validators: [],
  },
  // systemClass on a non-system field is ignored; sensitivity decides (§4.4).
  testUploadWithSystemClass: {
    key: 'testUploadWithSystemClass', label: 'T', dataType: 'string', sensitivity: 'confidential', source: 'upload', systemClass: 'audit', validators: [],
  },
};

vi.mock('../fields/registry', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../fields/registry')>();
  return {
    ...actual,
    getFieldDef: (key: string) => TEST_FIELDS[key] ?? actual.getFieldDef(key),
  };
});

const ROLES: readonly Role[] = ['viewer', 'editor', 'hr_admin', 'system_admin'];
const def = (key: string): FieldDef => TEST_FIELDS[key] as FieldDef;

describe('unclassified fields are denied to every role', () => {
  it.each(['testSystemNoClass', 'testSystemNoClassConfidential', 'testUnknownSource'])(
    '%s has no permission class',
    (key) => {
      expect(permissionClassOf(def(key))).toBeUndefined();
    },
  );

  it.each(['testSystemNoClass', 'testSystemNoClassConfidential', 'testUnknownSource'])(
    '%s -> none for each role and for all roles together',
    (key) => {
      for (const role of ROLES) {
        expect(fieldAccess([role], key)).toBe('none');
        expect(canRead([role], key)).toBe(false);
        expect(canWrite([role], key)).toBe(false);
      }
      expect(fieldAccess([...ROLES], key)).toBe('none');
    },
  );

  it('projectReadableFields drops unclassified fields even for System Admin', () => {
    const out = projectReadableFields(['system_admin'], { employeeId: 'X', testSystemNoClass: 'leak' });
    expect(out).toEqual({ employeeId: 'X' });
  });

  it('the mocked registry still serves real fields (sanity check of the mock)', () => {
    expect(canRead(['viewer'], 'employeeId')).toBe(true);
    expect(can(['viewer'], 'grid.view')).toBe(true);
  });
});

describe('future fields follow their permission class (§8.3)', () => {
  it('app.confidential: V/E hidden, H/S read-write', () => {
    expect(permissionClassOf(def('testAppConfidential'))).toBe('app.confidential');
    expect(ROLES.map((r) => fieldAccess([r], 'testAppConfidential'))).toEqual(['none', 'none', 'write', 'write']);
  });

  it('upload.confidential: V/E hidden, H/S read only', () => {
    expect(permissionClassOf(def('testUploadConfidential'))).toBe('upload.confidential');
    expect(ROLES.map((r) => fieldAccess([r], 'testUploadConfidential'))).toEqual(['none', 'none', 'read', 'read']);
  });

  it('systemClass is ignored for non-system fields', () => {
    expect(permissionClassOf(def('testUploadWithSystemClass'))).toBe('upload.confidential');
    expect(fieldAccess(['viewer'], 'testUploadWithSystemClass')).toBe('none');
  });
});
