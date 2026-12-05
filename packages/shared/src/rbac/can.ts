import { getFieldDef } from '../fields/registry';
import {
  ACTION_PERMISSIONS,
  FIELD_PERMISSION_MATRIX,
  permissionClassOf,
  type Action,
  type FieldAccess,
} from './permission-matrix';
import { isRole } from './roles';

/**
 * Central permission helpers. ALL editability/visibility decisions (UI column defs, route guards,
 * and the Phase 7 API) must go through these functions.
 *
 * - Deny by default: unknown roles, unknown fields and unclassified fields get no access.
 * - Multiple roles are a union (Q22).
 * - Non-`app` fields are never writable, whatever the matrix says (§8.1 rule 4, §11.3).
 */

const RANK: Readonly<Record<FieldAccess, number>> = { none: 0, read: 1, write: 2 };

export function fieldAccess(roles: readonly string[], fieldKey: string): FieldAccess {
  const field = getFieldDef(fieldKey);
  if (!field) return 'none';
  const cls = permissionClassOf(field);
  if (!cls) return 'none';

  let best: FieldAccess = 'none';
  for (const role of roles) {
    if (!isRole(role)) continue;
    const access = FIELD_PERMISSION_MATRIX[cls][role];
    if (RANK[access] > RANK[best]) best = access;
  }
  if (best === 'write' && field.source !== 'app') best = 'read';
  return best;
}

export function canRead(roles: readonly string[], fieldKey: string): boolean {
  return fieldAccess(roles, fieldKey) !== 'none';
}

export function canWrite(roles: readonly string[], fieldKey: string): boolean {
  return fieldAccess(roles, fieldKey) === 'write';
}

export function can(roles: readonly string[], action: Action): boolean {
  // Deny by default: an unknown action (or a prototype key such as "constructor") grants nothing.
  if (!Object.hasOwn(ACTION_PERMISSIONS, action)) return false;
  const allowed = ACTION_PERMISSIONS[action];
  return roles.some((r) => isRole(r) && allowed.includes(r));
}

/**
 * Returns a copy of `record` containing only the fields the roles may read. Unknown keys are dropped.
 * Used by the web data source now and by the API response serializer in Phase 7.
 */
export function projectReadableFields<T extends object>(roles: readonly string[], record: T): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(record) as (keyof T & string)[]) {
    if (canRead(roles, key)) out[key] = record[key];
  }
  return out;
}
