import { NgComponentOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import type { Action } from '@emp/shared';
import { environment } from '../environments/environment';
import { SessionStore } from './core/auth/session.store';

interface NavItem {
  readonly path: string;
  readonly label: string;
  readonly action: Action;
}

const NAV: readonly NavItem[] = [
  { path: '/employees', label: 'Employees', action: 'grid.view' },
  { path: '/uploads', label: 'Uploads', action: 'upload.manage' },
  { path: '/reports', label: 'Reports', action: 'report.nonSalary' },
  { path: '/admin', label: 'Admin', action: 'admin.area' },
];

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgComponentOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="shell__header">
      <span class="shell__brand">Employee Data</span>
      <span class="shell__badge" title="All employee records are fake. No real people.">Synthetic data</span>
      <nav class="shell__nav" aria-label="Main">
        @for (item of nav(); track item.path) {
          <a [routerLink]="item.path" routerLinkActive="active">{{ item.label }}</a>
        }
      </nav>
      <span class="shell__spacer"></span>
      @if (devToolbar; as toolbar) {
        <ng-container *ngComponentOutlet="toolbar" />
      }
      <span class="shell__user">{{ session.displayName() }} &middot; {{ session.roleLabels() }}</span>
    </header>
    <main class="shell__main">
      <router-outlet />
    </main>
  `,
})
export class App {
  protected readonly session = inject(SessionStore);
  protected readonly devToolbar = environment.devToolbar;
  protected readonly nav = computed(() => NAV.filter((item) => this.session.can(item.action)));
}
