import type { Provider, Type } from '@angular/core';
import type { Module } from 'ag-grid-community';

export interface AppEnvironment {
  readonly production: boolean;
  /** Providers for ROLE_PROVIDER. Hardcoded in Phases 2 to 4; replaced by /.auth/me in Phase 5. */
  readonly roleProviders: Provider[];
  /** Dev-only toolbar (role switcher). Must be `null` in production so it is tree-shaken out. */
  readonly devToolbar: Type<unknown> | null;
  /** Extra AG Grid modules for development only (e.g. ValidationModule for helpful console errors). */
  readonly agGridDevModules: readonly Module[];
}
