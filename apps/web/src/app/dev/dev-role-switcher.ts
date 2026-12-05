import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { isRole, KNOWN_ROLES, ROLE_LABELS } from '@emp/shared';
import { ROLE_PROVIDER } from '../core/auth/role-provider';
import { DevRoleProvider } from './dev-role-provider';

/**
 * DEV ONLY role switcher. Rendered via `environment.devToolbar`, which is `null` in production, so
 * this component never reaches the production bundle.
 */
@Component({
  selector: 'app-dev-role-switcher',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (provider) {
      <label class="dev-role-switcher" title="Development builds only. Not present in production.">
        <span class="dev-role-switcher__tag">DEV ONLY</span>
        Role
        <select [value]="current()" (change)="onChange($event)" aria-label="Development role switcher" data-testid="dev-role-switcher">
          @for (role of roles; track role) {
            <option [value]="role">{{ labels[role] }}</option>
          }
        </select>
      </label>
    }
  `,
  styles: `
    .dev-role-switcher { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.85rem; }
    .dev-role-switcher__tag {
      background: #b45309; color: #fff; border-radius: 3px; padding: 0.05rem 0.35rem;
      font-size: 0.7rem; font-weight: 700; letter-spacing: 0.04em;
    }
  `,
})
export class DevRoleSwitcher {
  /** Only usable when the writable dev provider is the active ROLE_PROVIDER (e.g. not in tests). */
  private readonly active = inject(ROLE_PROVIDER);
  protected readonly provider = this.active instanceof DevRoleProvider ? this.active : null;
  private readonly router = inject(Router);

  protected readonly roles = KNOWN_ROLES;
  protected readonly labels = ROLE_LABELS;
  protected readonly current = computed(() => this.provider?.roles()[0] ?? '');

  protected onChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (!this.provider || !isRole(value)) return;
    this.provider.setRoles([value]);
    // Re-run route guards for the current URL under the new role.
    void this.router.navigateByUrl(this.router.url, { onSameUrlNavigation: 'reload' });
  }
}
