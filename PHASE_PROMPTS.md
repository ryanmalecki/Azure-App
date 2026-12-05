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
Use the frontend-developer agent to follow ARCHITECTURE.md and ROADMAP.md (Phase 2) and scaffold the Angular app in apps/web (standalone components, strict TypeScript), plus packages/shared for the Field Registry, permission matrix, and validators. Build one page with an AG Grid (Community) showing 20 hardcoded synthetic employee rows: ID, first name, last name, salary, and hire date as upload-sourced, read-only fields, plus two app-managed sample fields (preferred name, next review date). Make all upload-sourced fields read-only for every role. Add inline editing with validation for the app-managed fields only (preferred name at most 100 characters with no formula characters; next review date valid and on or after hire date). Put the upload template EMP-v1 rules (ID pattern, names, salary numeric and positive, hire date valid) in packages/shared as upload validators, not wired to the grid. Add a temporary hardcoded "current role" service with a dev-only role switcher, excluded from production builds, that controls which columns are visible and editable per the RBAC matrix: salary visible only to HR Admin and System Admin, Viewer edits nothing, Editor edits app-managed internal fields only. No backend, no auth yet. Give me the commands to run it locally and confirm it builds with no warnings.
```

**Gate:** `ng serve` works; upload fields are read-only for every role; app-managed field editing, and salary visibility, differ per role as in the RBAC matrix.

---

## Phase 3: Tests and CI

```
Use the test-engineer agent to add unit tests for the role-based column visibility and editability logic (including upload-sourced fields being read-only for every role, and salary hidden from Viewer and Editor), the app-managed field validators, and the EMP-v1 upload validators in packages/shared, plus a Playwright smoke test that loads the grid, edits an app-managed cell, and verifies role differences. Reserve a slot in the test setup for SQL-container integration tests added in Phase 5A. Then use the devops-deployment-engineer agent to create a GitHub Actions workflow in .github/workflows that runs lint, unit tests, e2e tests, and the Angular build on every pull request, with least-privilege workflow permissions. Show me how to confirm a failing test blocks the PR.
```

**Gate:** deliberately break a test, see the pipeline fail, then fix it.

---

## Phase 4: Deploy the skeleton

```
Use the devops-deployment-engineer agent to write Bicep in infra/ for two Azure Static Web Apps resources, staging and production (Standard tier), in the region I choose (ask me, Q20), and extend the GitHub Actions workflow to deploy to production on merge to main, with PR preview environments (these are disabled in Phase 5A). Add security headers in staticwebapp.config.json. No database or secrets yet; data is synthetic only. Walk me through each manual step I must perform (az login, resource group, deployment tokens as GitHub Environment secrets). Do not run anything that creates Azure resources without showing me the command first.
```

**Gate:** the hardcoded grid is live on staging and production, deployed by the pipeline, and a PR preview works.

---

## Phase 5A: Identity platform (database-backed roles)

```
Use the devops-deployment-engineer agent to add to the Bicep, per ARCHITECTURE.md: Azure SQL (Entra-only auth, serverless; no auto-pause in production), a Function App linked to each SWA with a managed identity (no managed functions), Key Vault, App Insights, and GitHub OIDC deployment credentials. Add deploy-api.yml, db-migrate.yml (including the bootstrap System Admin step, driven by GitHub Environment variables), and the approval-gated db-ops.yml. Turn off PR previews; merges deploy to staging and production is promoted manually with approval. Then use the backend-api-developer agent to create the db/ migrations workspace with AppUser, Role, UserRoleAssignment, and RoleAssignmentAudit, the stored procedures for grant/revoke/activate/deactivate (no self-modification, never remove the last active System Admin, audit row in the same transaction), the API identity's least-privilege grants, and the rolesSource function that upserts AppUser by tenant ID + object ID and returns roles from the database, retrying briefly and failing closed with the roles_unavailable sentinel. Then use the test-engineer agent to add SQL-container integration tests for the procedures, guards, bootstrap, and rolesSource to the PR pipeline. Ask me for the bootstrap System Admin object IDs (Q26). Show me every command that creates Azure resources or touches a database before running it.
```

**Gate:** integration tests block PRs; the bootstrap admin and its audit row exist on staging; a db-ops grant is audited; rolesSource returns database roles (latency measured); no secrets in the repo.

---

## Phase 5B: SSO wiring and UI

```
Use the devops-deployment-engineer agent to register the Entra ID app for authentication only (single tenant, no App Roles or group claims), configure the custom SWA Entra provider and rolesSource, and set staticwebapp.config.json to require one of the four roles on every route (/uploads/* HR Admin and System Admin, /admin/* System Admin), with a no-access page for signed-in users without a role and a "couldn't verify your access" page for roles_unavailable. Then use the frontend-developer agent to replace the hardcoded role service with the real roles from /.auth/me, add Angular route guards, login/logout UI, and a "my access" page, and make sure the dev role switcher is not in production builds. Then use the test-engineer agent to add tests for role handling (mocked auth in CI) and write a manual test checklist for two real accounts with different roles, including a database-down sign-in.
```

**Gate:** unauthenticated users are sent to login; signed-in users without a role get no access; other tenants are blocked; each role sees only what the RBAC matrix allows; sign-in fails closed when the database is down; no role switcher in production.

---

## Phase 6: Security review of the skeleton

```
Use the reviewer-qa-lead agent to review the whole repo and the staging deployment: committed secrets, HTTPS enforcement, security headers, auth gating on every route, RBAC correctness, upload-sourced fields read-only in the UI, dependency vulnerabilities (npm audit), and CI pipeline permissions; plus the database (Entra-only auth, grants and DENYs, firewall), the linked Function App, identity tables and stored procedures (including race conditions on the last-System-Admin guard), the bootstrap and db-ops workflows, OIDC credentials, Key Vault, and rolesSource fail-closed behaviour. Produce a pass/fail report with blocking vs. non-blocking issues, file and line references, and the agent responsible for each fix. Treat as accepted limitations: synthetic data in the JavaScript bundle, role-revocation latency in Phases 5–6, and the interim public SQL endpoint. Do not fix anything yourself.
```

**Gate:** no blocking issues remain (send fixes to the responsible agent, then re-review).

---

## Phase 7: API stub, server-side RBAC, and role-admin UI

```
Use the backend-api-developer agent to extend the existing linked Function App in apps/api with GET /api/employees returning the same hardcoded synthetic data, plus PUT /api/employees/{id} that accepts app-managed fields only; any upload-sourced field returns 403 for every role. Build a shared secureRoute middleware that reads identity from the x-ms-client-principal header, re-reads the caller's roles from the database (cache of at most 60 seconds), and enforces the RBAC matrix and field-source rules, deny by default, including field-level read and write restrictions. Add /api/me and the admin endpoints for users and role assignments (System Admin only, no second approver, no self-modification, never remove the last System Admin, warning on privileged grants), with a role-audit view. Then use the frontend-developer agent to load the grid from the API, save app-field edits through it, switch the role provider to /api/me, and build the Admin UI (users, user detail, role audit). Then use the test-engineer agent to add 403 tests for every role/action/field combination, including direct API calls that bypass the UI, upload-field writes by HR Admin and System Admin, admin self-modification (403) and last-System-Admin removal (409), and a test that every function uses secureRoute. The API pipeline exists from Phase 5A; extend its tests.
```

**Gate:** a Viewer calling PUT directly gets 403; HR Admin or System Admin writing salary, hire date, names, or employee ID gets 403; Editor writing preferred name gets 200; non-HR/System Admin callers never receive salary; admin guards hold; a revoked user is denied within the cache window.

---

## Phase 8A: Employee database, upload pipeline, and audit trail

```
Use the devops-deployment-engineer agent to add a storage account (upload containers and queues), Defender for Storage malware scanning, and the upload hash key in Key Vault to the Bicep; SQL and Key Vault already exist. Then use the backend-api-developer agent to add migrations for Employee (app-managed fields, UploadHash and UploadHashVersion, DeletionSource, DeletedByUploadBatchId), EmployeeChangeLog (Source, UploadBatchId), UploadBatch (Full/Delta mode, row, deleted, and restored counts, confirmation), and UploadRow, and replace the hardcoded data with real queries. Build the shared ingestion pipeline for upload template EMP-v1, running in queue-triggered functions: malware scan → parse (.csv/.xlsx, with formula-injection protection and size limits) → validate → match on employee ID → HMAC-SHA256 hash fast path plus field-by-field diff → auto soft-delete employees missing from Full uploads and auto-restore reappearing ones (Delta uploads never delete) → guards (mandatory Full/Delta, partial-file check, typed confirmation above the deletion threshold) → preview → apply all-or-nothing in one transaction → change log. Employees are created only by uploads. Every write must log field, old value, new value, actor, source, upload batch, and timestamp. Then use the test-engineer agent to verify audit entries for upload insert, update, unchanged, delete, and restore, grid edits, and manual delete/restore; that Delta never deletes; the guards; the hash fast path; all-or-nothing apply; a 50k-row apply within target; and that no write path bypasses logging or writes upload fields outside the pipeline. Show me the migration and deployment steps before running anything against Azure.
```

**Gate:** all tests green; on staging, the synthetic sequence (initial load, then 3 changes, 5 removals, 2 reappearances) produces exactly the expected insert, update, delete, and restore counts and change-log rows; a 50k-row apply finishes within target.

---

## Phase 8B: Upload UI, network hardening, and the real-data gate

```
Use the frontend-developer agent to build /uploads: template download, a required Full/Delta selector with an explanation, upload status, a preview with "N will be soft-deleted" and "N will be restored" lists and field diffs, errors, typed deletion confirmation, Apply/Cancel, and upload history; and show deleted rows in the grid for HR Admin and System Admin with deletion-source badges. Use the devops-deployment-engineer agent to add VNet integration and private endpoints for SQL, Storage, and Key Vault, turn public access off, and keep an in-network path for migrations and db-ops. Use the test-engineer agent to add Playwright e2e tests on staging (including the confirmation and restore flows), tests that Viewer and Editor are blocked from /uploads and the upload APIs, and network smoke tests. Before real data is loaded, ask me about salary basis and currency (Q9), audit retention and erasure (Q11), and retention of uploaded files and snapshots (Q39). Show me every Azure change before running it.
```

**Gate:** end-to-end upload works on staging with private networking. Real employee data may be loaded only after this gate and after Q9, Q11, and Q39 are answered.

---

## Phase 9A: Automated HR/payroll feed

```
Use the devops-deployment-engineer agent to add the feed-inbox container, Event Grid wiring, a user-assigned feed managed identity, write-only external access for the source system (SFTP local user or create-only SAS), and missed-delivery and held-batch alerts. Use the backend-api-developer agent to add the feed source adapter to the existing ingestion pipeline: filename Full/Delta mode token that must match the configured mode, auto-apply thresholds (hold on any rejected row or more than 2% deletions), the Held state, and a schedule monitor. Use the frontend-developer agent to show held feed batches for HR Admin and System Admin to review. Use the test-engineer agent to test unattended runs, threshold holds, mode mismatches, and malware quarantine. Ask me for the feed's source system, delivery method, schedule, and format (Q36) before starting.
```

**Gate:** two consecutive scheduled runs on staging behave correctly (apply, or hold with a correct reason), and alerts fire.

---

## Phase 9B: Reports and production readiness

```
Use the backend-api-developer agent to implement the report endpoints in ARCHITECTURE.md (change history by employee, by field, salary history, point-in-time snapshot, upload batch history and diff, deleted-by-upload) with date-range filters and RBAC, server-side CSV export, the access audit log, and the nightly hash integrity check. Use the frontend-developer agent to build the reports UI with AG Grid and CSV/xlsx export. Use the test-engineer agent to seed known upload sequences and assert report output per role. Finish with the reviewer-qa-lead agent for a full production-readiness review, including the automated feed.
```

**Gate:** reviewer-qa-lead signs off, and the 50k-row grid load is under 5 seconds (p75).
