import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree, type ActivatedRouteSnapshot, type RouterStateSnapshot } from '@angular/router';
import type { Action, Role } from '@emp/shared';
import { requireAction } from './require-action.guard';
import { ROLE_PROVIDER } from './role-provider';
import { StaticRoleProvider } from './static-role-provider';

/** Route -> action, and who may enter, per ARCHITECTURE.md §8.4 / §8.6 (written out, not derived). */
const ROUTE_ACCESS: readonly { route: string; action: Action; allowed: readonly Role[] }[] = [
  { route: '/employees', action: 'grid.view', allowed: ['viewer', 'editor', 'hr_admin', 'system_admin'] },
  { route: '/uploads', action: 'upload.manage', allowed: ['hr_admin', 'system_admin'] },
  { route: '/reports', action: 'report.nonSalary', allowed: ['viewer', 'editor', 'hr_admin', 'system_admin'] },
  { route: '/admin', action: 'admin.area', allowed: ['system_admin'] },
];
const ROLES: readonly Role[] = ['viewer', 'editor', 'hr_admin', 'system_admin'];

function runGuard(roles: readonly Role[], action: Action): boolean | UrlTree {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: ROLE_PROVIDER, useValue: new StaticRoleProvider(roles) }],
  });
  return TestBed.runInInjectionContext(
    () => requireAction(action)({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot) as boolean | UrlTree,
  );
}

describe('requireAction guard', () => {
  const cases = ROUTE_ACCESS.flatMap(({ route, action, allowed }) =>
    ROLES.map((role) => ({ route, action, role, allowed: allowed.includes(role) })),
  );

  it.each(cases)('$role -> $route allowed=$allowed', ({ action, role, allowed }) => {
    const result = runGuard([role], action);
    if (allowed) {
      expect(result).toBe(true);
    } else {
      expect(result).toBeInstanceOf(UrlTree);
      expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/unauthorized');
    }
  });

  it('no roles -> redirected to /unauthorized everywhere', () => {
    for (const { action } of ROUTE_ACCESS) expect(runGuard([], action)).toBeInstanceOf(UrlTree);
  });
});
