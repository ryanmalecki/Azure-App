import { ROLE_PROVIDER } from '../app/core/auth/role-provider';
import { StaticRoleProvider } from '../app/core/auth/static-role-provider';
import type { AppEnvironment } from './app-environment';

/**
 * Production environment. Deliberately imports nothing from `app/dev/`, so the role switcher is not
 * in the production bundle. Until Phase 5 wires /.auth/me, production runs as the least-privileged role.
 */
export const environment: AppEnvironment = {
  production: true,
  roleProviders: [{ provide: ROLE_PROVIDER, useFactory: () => new StaticRoleProvider(['viewer']) }],
  devToolbar: null,
  agGridDevModules: [],
};
