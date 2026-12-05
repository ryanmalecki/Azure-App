import { ValidationModule } from 'ag-grid-community';
import { ROLE_PROVIDER } from '../app/core/auth/role-provider';
import { DevRoleProvider } from '../app/dev/dev-role-provider';
import { DevRoleSwitcher } from '../app/dev/dev-role-switcher';
import type { AppEnvironment } from './app-environment';

/** Development environment (`ng serve`). Swapped in via fileReplacements; never used by `ng build`. */
export const environment: AppEnvironment = {
  production: false,
  roleProviders: [DevRoleProvider, { provide: ROLE_PROVIDER, useExisting: DevRoleProvider }],
  devToolbar: DevRoleSwitcher,
  agGridDevModules: [ValidationModule],
};
