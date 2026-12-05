import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import type { Action } from '@emp/shared';
import { SessionStore } from './session.store';

/** Route guard: allows navigation only if the current roles permit `action` (§8.4). Cosmetic; the API enforces. */
export function requireAction(action: Action): CanActivateFn {
  return () => inject(SessionStore).can(action) || inject(Router).createUrlTree(['/unauthorized']);
}
