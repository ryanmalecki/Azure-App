import { computed, inject } from '@angular/core';
import { signalStore, withComputed, withMethods, withProps } from '@ngrx/signals';
import { can, canRead, canWrite, ROLE_LABELS, type Action } from '@emp/shared';
import { ROLE_PROVIDER } from './role-provider';

/**
 * Session state: who is signed in and what they may do. All permission checks delegate to the
 * central helpers in @emp/shared, so editability logic lives in exactly one place.
 */
export const SessionStore = signalStore(
  { providedIn: 'root' },
  withProps(() => ({ _provider: inject(ROLE_PROVIDER) })),
  withComputed(({ _provider }) => ({
    roles: _provider.roles,
    displayName: _provider.displayName,
  })),
  withComputed(({ roles }) => ({
    roleLabels: computed(() => roles().map((r) => ROLE_LABELS[r]).join(', ') || 'No role'),
  })),
  withMethods(({ roles }) => ({
    can: (action: Action): boolean => can(roles(), action),
    canRead: (fieldKey: string): boolean => canRead(roles(), fieldKey),
    canWrite: (fieldKey: string): boolean => canWrite(roles(), fieldKey),
  })),
);
