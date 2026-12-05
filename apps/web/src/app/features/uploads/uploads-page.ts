import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder page. Implemented in Phase 8B (HR Admin and System Admin only). */
@Component({
  selector: 'app-uploads-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Uploads</h1>
    <p>Manual HR data uploads (template EMP-v1) arrive in Phase 8B.</p>
  `,
})
export class UploadsPage {}
