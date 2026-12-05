import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder page. Implemented from Phase 5 (System Admin only). */
@Component({
  selector: 'app-admin-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Admin</h1>
    <p>Role administration arrives in Phase 7.</p>
  `,
})
export class AdminPage {}
