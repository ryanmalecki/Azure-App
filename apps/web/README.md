# @emp/web

Angular front end for the employee data app (Phase 2 skeleton). Hardcoded **synthetic** data only; no backend or auth yet.

## Run locally

Run these from the repository root (npm workspaces):

```bash
export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"   # if node isn't already on your PATH
npm install
npm start            # dev server on http://localhost:4200/employees (includes the dev-only role switcher)
npm run build        # production build to dist/web (no role switcher, fixed Viewer role)
npm run lint
npm test
```

## Notes

- **Roles.** `ROLE_PROVIDER` (`src/app/core/auth/role-provider.ts`) is an injection token. Dev builds use `DevRoleProvider` plus the role switcher in the header. Production builds use a fixed `viewer` role until Phase 5 swaps in `/.auth/me`. Both are wired in `src/environments/`.
- **Permissions.** All visibility and editability rules come from `@emp/shared` (`canRead`, `canWrite`, `can`). Don't add role checks anywhere else.
- **Grid.** Upload-sourced columns are read-only for every role. Only `preferredName` and `nextReviewDate` can be edited, and only by Editor, HR Admin and System Admin. Salary columns aren't created at all for Viewer and Editor.
