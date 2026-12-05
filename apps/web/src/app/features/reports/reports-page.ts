import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder page. Implemented in Phase 9B. */
@Component({
  selector: 'app-reports-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Reports</h1>
    <p>Change history, snapshot and upload reports arrive in Phase 9B.</p>
  `,
})
export class ReportsPage {}
