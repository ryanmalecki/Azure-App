# Phase Prompts for Claude Code

Paste each prompt into Claude Code in order. Start a new git branch per phase, review the diff, and only move on once the gate is met.

---

## Phase 1: Architecture

```
Use the architect agent to produce ARCHITECTURE.md and ROADMAP.md for an Angular employee data management app hosted on Azure Static Web Apps. Requirements: employee records (employee ID, first name, last name, salary, hire date, plus extensible fields) with field-level change history; on-demand reports; Entra ID SSO; role-based access control; AG Grid as the Excel-like UI. Plan the full app, but mark Phases 1-6 as the initial scope (hardcoded data, no database or API yet: grid skeleton, tests, CI/CD, deploy, SSO + RBAC, security review) and everything else as later. Include the RBAC matrix (roles x fields x actions x reports), the data model, the API route list, the Azure SQL vs. alternative decision with tradeoffs, and the repo folder structure. Do not write any application code. Stop and ask me about anything ambiguous, including AG Grid Community vs. Enterprise.
```

**Gate:** you've read and approved both docs.

---

## Phase 2: Local frontend skeleton

```
Use the frontend-developer agent to follow ARCHITECTURE.md and scaffold the Angular app in apps/web (standalone components, strict TypeScript). Build one page with an AG Grid showing 20 hardcoded employee rows (ID, first name, last name, salary, hire date). Add inline editing with validation (salary numeric and positive, hire date valid, ID read-only). Add a temporary hardcoded "current role" service that controls which columns are editable, per the RBAC matrix. No backend, no auth yet. Give me the commands to run it locally and confirm it builds with no warnings.
```

**Gate:** `ng serve` works and editing behaves differently per role.

---

## Phase 3: Tests and CI

```
Use the test-engineer agent to add unit tests for the role-based column editability logic and the cell validation rules, plus a Playwright smoke test that loads the grid, edits a cell, and verifies role differences. Then use the devops-deployment-engineer agent to create a GitHub Actions workflow in .github/workflows that runs lint, unit tests, e2e tests, and the Angular build on every pull request. Show me how to confirm a failing test blocks the PR.
```

**Gate:** deliberately break a test, see the pipeline fail, then fix it.

---

## Phase 4: Deploy the skeleton

```
Use the devops-deployment-engineer agent to write Bicep in infra/ for an Azure Static Web Apps resource (Standard tier) and extend the GitHub Actions workflow to deploy to production on merge to main, with PR preview environments. No database or secrets yet. Walk me through each manual step I must perform (az login, resource group, GitHub token or deployment token as a repo secret). Do not run anything that creates Azure resources without showing me the command first.
```

**Gate:** the hardcoded grid is live at an Azure URL, deployed by the pipeline.

---

## Phase 5: SSO and RBAC

```
Use the devops-deployment-engineer agent to configure Entra ID authentication for the Static Web App: app registration steps, staticwebapp.config.json requiring login on all routes, and role mapping to match the RBAC matrix (tell me whether Entra groups, App Roles, or SWA invitations are the best fit and why). Then use the frontend-developer agent to replace the hardcoded role service with the real role from /.auth/me, add Angular route guards, and add login/logout UI. Then use the test-engineer agent to add tests for role handling (mocked auth in CI) and write a manual test checklist for two real accounts with different roles.
```

**Gate:** unauthenticated users can't see anything, and each role sees only what it should.

---

## Phase 6: Security review of the skeleton

```
Use the reviewer-qa-lead agent to review the whole repo and the staging deployment: committed secrets, HTTPS enforcement, auth gating on every route, RBAC correctness, dependency vulnerabilities (npm audit), and CI pipeline permissions. Produce a pass/fail report with blocking vs. non-blocking issues, file and line references, and the agent responsible for each fix. Do not fix anything yourself.
```

**Gate:** no blocking issues remain (send fixes to the responsible agent, then re-review).

---

## Phase 7: API stub with server-side RBAC

```
Use the backend-api-developer agent to add an Azure Functions API in apps/api with a GET /api/employees endpoint returning the same hardcoded data, plus PUT /api/employees/{id}. Build a shared role-checking middleware that reads the x-ms-client-principal header and enforces the RBAC matrix, deny by default, including field-level write restrictions. Then use the frontend-developer agent to load the grid from the API and save edits through it. Then use the test-engineer agent to add 403 tests for every role/action/field combination, including direct API calls that bypass the UI. Update the CI pipeline to build and deploy the API.
```

**Gate:** a Viewer calling PUT directly gets 403.

---

## Phase 8: Database and audit trail

```
Use the devops-deployment-engineer agent to add Azure SQL and Key Vault to the Bicep, with the connection string supplied to the Functions app via Key Vault reference. Then use the backend-api-developer agent to add migrations, the Employee table, and the change-tracking mechanism chosen in ARCHITECTURE.md, and replace the hardcoded data with real queries. Every write must log field, old value, new value, actor, and timestamp. Then use the test-engineer agent to verify audit entries for create, update, and delete, and that no write path bypasses logging. Show me the migration and deployment steps before running anything against Azure.
```

**Gate:** every change produces a correct audit record, verified by tests.

---

## Phase 9: Reports and full features

```
Use the backend-api-developer agent to implement the report endpoints in ARCHITECTURE.md (change history by employee, by field, salary history, point-in-time snapshot) with date-range filters and RBAC. Use the frontend-developer agent to build the reports UI with AG Grid and export. Use the test-engineer agent to seed known data, apply known changes, and assert report output. Finish with the reviewer-qa-lead agent for a full production-readiness review.
```

**Gate:** reviewer-qa-lead signs off.
