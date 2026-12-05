import { Injectable, signal } from '@angular/core';
import type { Role } from '@emp/shared';
import type { RoleProvider } from '../core/auth/role-provider';

/**
 * DEV ONLY. Writable role provider used by the role switcher. Referenced only from
 * environment.development.ts, so it is excluded from production builds.
 */
@Injectable()
export class DevRoleProvider implements RoleProvider {
  private readonly _roles = signal<readonly Role[]>(['hr_admin']);
  readonly roles = this._roles.asReadonly();
  readonly displayName = signal('Dev user (synthetic)').asReadonly();

  setRoles(roles: readonly Role[]): void {
    this._roles.set(Object.freeze([...roles]));
  }
}
