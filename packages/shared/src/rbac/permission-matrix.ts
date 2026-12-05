import type { FieldDef } from '../fields/field-def';
import type { Role } from './roles';

/**
 * RBAC matrix (ARCHITECTURE.md §8.3 and §8.4). This file is the single source of truth for who can
 * read/write which class of field and perform which action. Do not duplicate these rules elsewhere;
 * use the helpers in `can.ts`.
 */

export type FieldAccess = 'none' | 'read' | 'write';

export type PermissionClass =
  | 'upload.internal'
  | 'upload.confidential'
  | 'app.internal'
  | 'app.confidential'
  | 'system.audit'
  | 'system.lifecycle'
  | 'system.secret';

/**
 * Field access per permission class. Upload fields are "R" here even for HR/System Admin: their "U"
 * (change via upload) is the `upload.manage` action, never a grid/API write.
 */
export const FIELD_PERMISSION_MATRIX: Readonly<Record<PermissionClass, Readonly<Record<Role, FieldAccess>>>> = {
  'upload.internal': { viewer: 'read', editor: 'read', hr_admin: 'read', system_admin: 'read' },
  'upload.confidential': { viewer: 'none', editor: 'none', hr_admin: 'read', system_admin: 'read' },
  'app.internal': { viewer: 'read', editor: 'write', hr_admin: 'write', system_admin: 'write' },
  'app.confidential': { viewer: 'none', editor: 'none', hr_admin: 'write', system_admin: 'write' },
  'system.audit': { viewer: 'read', editor: 'read', hr_admin: 'read', system_admin: 'read' },
  'system.lifecycle': { viewer: 'none', editor: 'none', hr_admin: 'read', system_admin: 'read' },
  'system.secret': { viewer: 'none', editor: 'none', hr_admin: 'none', system_admin: 'none' },
};

/** Returns the permission class of a registry entry, or `undefined` if it is unclassified (denied). */
export function permissionClassOf(field: FieldDef): PermissionClass | undefined {
  switch (field.source) {
    case 'upload':
    case 'app':
      return `${field.source}.${field.sensitivity}`;
    case 'system':
      return field.systemClass ? `system.${field.systemClass}` : undefined;
    default:
      return undefined;
  }
}

export type Action =
  | 'grid.view'
  | 'employee.editAppFields'
  | 'employee.deleteRestore'
  | 'upload.manage'
  | 'export.visibleColumns'
  | 'report.nonSalary'
  | 'report.salaryHistory'
  | 'report.uploads'
  | 'audit.access'
  | 'admin.area'
  | 'admin.manageRoles';

/** Action and report permissions (§8.4). */
export const ACTION_PERMISSIONS: Readonly<Record<Action, readonly Role[]>> = {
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
