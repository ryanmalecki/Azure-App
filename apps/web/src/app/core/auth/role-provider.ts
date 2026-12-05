import { InjectionToken, type Signal } from '@angular/core';
import type { Role } from '@emp/shared';

/**
 * Source of the signed-in user's roles. Swappable by design (ARCHITECTURE.md §11.3):
 * hardcoded (Phases 2 to 4) -> `/.auth/me` (Phases 5, 6) -> `/api/me` (Phase 7+).
 *
 * UI decisions based on these roles are cosmetic; the API is the real enforcement point.
 */
export interface RoleProvider {
  readonly roles: Signal<readonly Role[]>;
  readonly displayName: Signal<string>;
}

export const ROLE_PROVIDER = new InjectionToken<RoleProvider>('ROLE_PROVIDER');
