import { signal, type Signal } from '@angular/core';
import type { Role } from '@emp/shared';
import type { RoleProvider } from './role-provider';

/** Fixed, read-only roles. Used by production builds until Phase 5 replaces it with `/.auth/me`. */
export class StaticRoleProvider implements RoleProvider {
  readonly roles: Signal<readonly Role[]>;
  readonly displayName: Signal<string>;

  constructor(roles: readonly Role[], displayName = 'Synthetic user') {
    this.roles = signal(Object.freeze([...roles])).asReadonly();
    this.displayName = signal(displayName).asReadonly();
  }
}
