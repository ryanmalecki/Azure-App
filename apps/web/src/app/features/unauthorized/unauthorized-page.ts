import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder page. Shown when a route guard denies access. */
@Component({
  selector: 'app-unauthorized-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Not authorized</h1>
    <p>Your role does not have access to that page.</p>
  `,
})
export class UnauthorizedPage {}
