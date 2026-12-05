# ROADMAP.md: Employee Data Management App

| | |
|---|---|
| Status | **DRAFT for approval (Phase 1 gate), revision 4: upload semantics finalized, feed moved into Phase 9** |
| Source of truth for phases | [PHASE_PROMPTS.md](./PHASE_PROMPTS.md) (see deviations below) |
| Design reference | [ARCHITECTURE.md](./ARCHITECTURE.md) |
| Working convention | One git branch per phase or sub-phase. Review the diff. Don't start the next phase until the gate is met |

> **Hard prerequisite:** Phase 2 must not start until the user approves ARCHITECTURE.md **Section 4 (incl. 4.5)** and **Section 8**. No open question blocks Phase 2.

---

## Deviation from PHASE_PROMPTS.md (action for the user)

- **Revision 2:** roles in SQL. Database, linked Function App, and migrations moved to Phase 5.
- **Revision 3:** employee data upload-only; upload fields read-only in the grid; manual upload pipeline + change hash in Phase 8.
- **Revision 4:** Full uploads auto-soft-delete missing employees and auto-restore reappearing ones; fixed template; **the automated feed is part of Phase 9** (9A feed, 9B reports + production readiness).

**This roadmap deviates from PHASE_PROMPTS.md Phases 2, 3, 5, 6, 7, 8, and 9, with small changes to 4.** The architect did not edit PHASE_PROMPTS.md. Suggested rewording:

| Phase | Current prompt text | Change to |
|---|---|---|
| 2 | "Build one page with an AG Grid showing 20 hardcoded employee rows (ID, first name, last name, salary, hire date)." | "...20 hardcoded **synthetic** employee rows: ID, first name, last name, salary, hire date as **upload-sourced, read-only fields**, plus two **app-managed sample fields** (preferred name, next review date)." |
| 2 | "Add inline editing with validation (salary numeric and positive, hire date valid, ID read-only)." | "Make **all upload-sourced fields read-only for every role**. Add inline editing with validation **for the app-managed fields only** (preferred name ≤ 100 chars, no formula characters; next review date valid and ≥ hire date). Put the salary/hire-date/name/ID rules of upload template EMP-v1 in packages/shared as **upload validators** (not wired to the grid)." |
| 2 | "...temporary hardcoded "current role" service that controls which columns are editable, per the RBAC matrix." | Unchanged. Add: "Salary visible only to HR Admin and System Admin; Viewer edits nothing." |
| 3 | "unit tests for the role-based column editability logic and the cell validation rules, plus a Playwright smoke test that loads the grid, edits a cell, and verifies role differences" | "...unit tests for editability (**incl. upload fields read-only for every role**), app-field validators, **and the EMP-v1 upload validators**; Playwright smoke test editing an **app-managed** cell" |
| 4 | "Bicep in infra/ for an Azure Static Web Apps resource (Standard tier)" | "...for **two** SWA resources, staging and production (Standard tier)" |
| 4 | "deploy to production on merge to main, with PR preview environments" | Unchanged. Add: "(PR previews are disabled in Phase 5)" |
| 5 | Entire prompt, incl. "tell me whether Entra groups, App Roles, or SWA invitations are the best fit" | Split into **5A** (Azure SQL, linked Function App with MI, Key Vault, OIDC, `db/` migrations for AppUser/Role/UserRoleAssignment/RoleAssignmentAudit + procedures, bootstrap System Admin, `rolesSource` by tid + oid, fail closed, SQL container tests) and **5B** (Entra app for authentication only, SWA auth config and routes, `/.auth/me`, guards, login UI, no-access pages, tests, manual checklist). **Roles come from the database** |
| 6 | "...committed secrets, HTTPS enforcement, auth gating on every route, RBAC correctness, dependency vulnerabilities (npm audit), and CI pipeline permissions" | Append: "plus the database, linked Function App, identity tables and procedures, bootstrap/db-ops workflows, OIDC credentials, and rolesSource fail-closed behaviour" |
| 7 | "add an Azure Functions API in apps/api with a GET /api/employees ... plus PUT /api/employees/{id}" | "**extend the existing linked Function App**; PUT accepts **app-managed fields only**, and any upload-sourced field returns 403 for every role" |
| 7 | "...reads the x-ms-client-principal header and enforces the RBAC matrix..." | "...reads **identity** from the header, **re-reads roles from the database** (≤ 60 s cache), enforces the matrix and field-source rules" |
| 7 | (not present) | Add: "Admin endpoints and Admin UI for granting/revoking roles (System Admin only, **no second approver**, no self-modification, never remove the last System Admin, privileged-grant warning), with audit view." Tests: "admin guards and upload-field 403s" |
| 7 | "Update the CI pipeline to build and deploy the API." | "The API pipeline exists from Phase 5; extend its tests." |
| 8 | "add Azure SQL and Key Vault to the Bicep, with the connection string supplied to the Functions app via Key Vault reference" | **8A:** "SQL and Key Vault exist. Add a storage account (upload containers, queues), Defender for Storage malware scanning, and the upload hash key." **8B:** "network hardening (VNet + private endpoints for SQL, Storage, Key Vault)" |
| 8 | "add migrations, the Employee table, and the change-tracking mechanism ... replace the hardcoded data with real queries" | **8A:** "migrations for Employee (app fields, UploadHash/Version, DeletionSource, DeletedByUploadBatchId), EmployeeChangeLog (Source, UploadBatchId), UploadBatch (Mode, deleted/restored counts, confirmation), UploadRow. Build the shared ingestion pipeline for template EMP-v1: parse → validate → match on employee ID → HMAC hash + field diff → **auto soft-delete rows missing from Full uploads, auto-restore reappearing ones** → guards (mandatory Full/Delta, partial-file check, typed confirmation above the deletion threshold) → preview → apply in one transaction → change log. Employees come only from uploads." **8B:** "frontend-developer builds /uploads (mode selector, preview with deletion and restoration lists, typed confirmation, apply, history)" |
| 8 | "verify audit entries for create, update, and delete, and that no write path bypasses logging" | "...verify audit entries for upload insert/update/unchanged/**delete/restore**, grid edits, manual delete/restore; delta never deletes; guards; hash fast path; all-or-nothing; no write path bypasses logging or writes upload fields outside the pipeline" |
| 9 | Entire prompt | **9A (feed):** "Use the devops-deployment-engineer agent to add the feed-inbox container, Event Grid wiring, a user-assigned feed managed identity, write-only external access for the source system (SFTP local user or create-only SAS), and missed-delivery/held-batch alerts. Use the backend-api-developer agent to add the feed source adapter to the existing ingestion pipeline (filename mode token, auto-apply thresholds, Held state, schedule monitor). Use the frontend-developer agent to show held feed batches. Use the test-engineer agent to test unattended runs, threshold holds, mode mismatches, and malware quarantine." **9B (reports + readiness):** "Use the backend-api-developer agent to implement the report endpoints in ARCHITECTURE.md (change history by employee, by field, salary history, point-in-time snapshot, upload batch diff, deleted-by-upload) with date-range filters and RBAC, server CSV export, the access audit log, and the nightly hash integrity check. Use the frontend-developer agent to build the reports UI with AG Grid and CSV/xlsx export. Use the test-engineer agent to seed known upload sequences and assert report output per role. Finish with the reviewer-qa-lead agent for a full production-readiness review **including the feed**." |

---

## Overview

```mermaid
flowchart LR
    subgraph INITIAL["INITIAL SCOPE: hardcoded synthetic employee data"]
        P1["1. Architecture"] --> P2["2. Frontend skeleton"]
        P2 --> P3["3. Tests + CI"]
        P3 --> P4["4. Deploy (2x SWA)"]
        P4 --> P5A["5A. Identity platform"]
        P5A --> P5B["5B. SSO wiring + UI"]
        P5B --> P6["6. Security review"]
    end
    subgraph LATER["LATER"]
        P7["7. API stub + server RBAC<br/>+ role-admin UI"] --> P8A["8A. Employee DB + manual<br/>ingestion pipeline + hash + audit"]
        P8A --> P8B["8B. Upload UI + network<br/>hardening (real-data gate)"]
        P8B --> P9A["9A. Automated feed"]
        P9A --> P9B["9B. Reports + production<br/>readiness review"]
    end
    P6 --> P7
    P9B --> B["Beyond backlog"]
```

| Phase | Title | Scope | Primary owner(s) | Gate |
|---|---|---|---|---|
| 1 | Architecture | **INITIAL** | architect | User approves both docs |
| 2 | Frontend skeleton | **INITIAL** | frontend-developer | App-field editing differs per role; upload fields read-only for all |
| 3 | Tests and CI | **INITIAL** | test-engineer, devops | Broken test fails the PR |
| 4 | Deploy skeleton | **INITIAL** | devops | Live on staging + prod via pipeline |
| 5A | Identity platform | **INITIAL** | devops, backend, test-engineer | `rolesSource` returns DB roles; guards proven |
| 5B | SSO wiring and UI | **INITIAL** | devops, frontend, test-engineer | Each role sees only what it should; fails closed |
| 6 | Security review | **INITIAL** | reviewer-qa-lead | No blocking issues |
| 7 | API stub, server RBAC, role-admin UI | LATER | backend, frontend, test-engineer, devops | Viewer PUT → 403; upload-field PUT → 403 for all; admin guards |
| 8A | Employee DB, manual ingestion pipeline, hash, audit | LATER | backend, devops, test-engineer (+ frontend vs mocks) | Pipeline incl. delete/restore + guards verified on staging |
| 8B | Upload UI, network hardening | LATER | frontend, devops, test-engineer | End-to-end upload on private network; **real data allowed after** |
| 9A | Automated feed | LATER | devops, backend, frontend, test-engineer | Unattended feed runs apply or hold correctly |
| 9B | Reports, production readiness | LATER | backend, frontend, test-engineer, reviewer-qa-lead | reviewer-qa-lead sign-off (incl. feed) |

---

# INITIAL SCOPE (Phases 1 to 6)

> Hardcoded **synthetic** employee data that stands in for "data from uploads". Role assignments are real from Phase 5.

---

## Phase 1: Architecture `INITIAL`

| | |
|---|---|
| **Owner** | architect |
| **Parallel work** | None |
| **Dependencies** | PHASE_PROMPTS.md |

**Deliverables:** `ARCHITECTURE.md`, `ROADMAP.md` (revision 4).

**Gate:**
- User approves both docs.
- User updates PHASE_PROMPTS.md per the deviation table (or follows ROADMAP.md).
- frontend-developer records the accepted decisions as ADRs during Phase 2, using the architect's text.

**Key risks:** RBAC/field-source changes after code (single matrix + registry); PHASE_PROMPTS drift (deviation table).

---

## Phase 2: Local frontend skeleton `INITIAL`

| | |
|---|---|
| **Owner** | frontend-developer |
| **Parallel work** | test-engineer drafts the test plan |
| **Dependencies** | Phase 1 |

**Deliverables**
- npm workspaces root and scripts.
- `packages/shared`:
  - roles, matrix, `can.ts`;
  - **Field Registry** (`source`, `includeInUploadHash`, `templateHeader`);
  - app-field validators;
  - **upload validators per template EMP-v1**;
  - DTOs.
- `apps/web`: standalone, strict, lazy routes (`/employees`; placeholders `/uploads`, `/reports`, `/admin`), SignalStore.
- AG Grid with 20 synthetic rows. Upload columns read-only for all roles (style + tooltip). App columns `preferredName`, `nextReviewDate` editable per role with validation. Salary visible to H/S only.
- Hardcoded role provider + switcher; dirty highlighting, Save/Discard; CSV export for all roles with escaping; `inlineCritical` off.

**Gate:**
- Zero-warning build; `ng serve` works.
- **Viewer:** no edits, no salary.
- **Editor:** edits app fields, no salary.
- **HR Admin / System Admin:** see salary, edit app fields, **can't edit any upload field**.

**Key risks:** scattered editability logic (central `canWrite`); users expecting inline salary edits (tooltip, ADR).

---

## Phase 3: Tests and CI `INITIAL`

| | |
|---|---|
| **Owners** | test-engineer, devops |
| **Parallel work** | Yes |
| **Dependencies** | Phase 2 |

**Deliverables:**
- **Unit tests:**
  - role × field read/write;
  - every role × every upload field → not writable;
  - unclassified denied;
  - registry rules;
  - app-field validators;
  - **EMP-v1 upload validators** (ID pattern, salary boundaries, date formats);
  - column defs.
- **Playwright:** edit an app cell, role differences.
- **`ci.yml`:** lint, typecheck, unit, e2e, build, audit, gitleaks; integration slot for 5A.

**Gate:** a broken test blocks the PR.

---

## Phase 4: Deploy the skeleton `INITIAL`

| | |
|---|---|
| **Owner** | devops |
| **Parallel work** | frontend (headers) |
| **Dependencies** | Phase 3; **Q20 (region) input** |

**Deliverables:** two SWA Standard resources (Q29, resolved); `deploy-swa.yml` (prod on merge + PR previews); headers; runbook.

**Gate:** live on staging + prod; a PR preview works.

**Key risks:** public until 5B (synthetic data; R1).

---

## Phase 5A: Identity platform `INITIAL`

| | |
|---|---|
| **Owners** | devops, backend-api-developer, test-engineer |
| **Parallel work** | devops ∥ backend ∥ test-engineer |
| **Dependencies** | Phase 4; **Q26 (bootstrap admin object IDs) input**; Q19, Q28 defaults |

**Deliverables:**
- **Infra:** SQL (Entra-only), linked Function App (MI), Key Vault, App Insights, OIDC.
- **Pipelines:** `deploy-api.yml`, `db-migrate.yml` (+ bootstrap), `db-ops.yml`; PR previews off; staging-on-merge, manual prod promotion.
- **Database:** `db/` identity migrations + procs (self-modification and last-System-Admin guards; no second approver).
- **API:** `rolesSource` (tid + oid, sentinel).
- **Tests:** SQL container integration tests.
- **Runbooks.**

**Gate:** integration tests block PRs; bootstrap admin + audit on staging; `db-ops` grant audited; `rolesSource` returns DB roles (latency measured); no secrets.

**Key risks:** large infra jump; U4/U5; bootstrap admin has salary access (choose deliberately).

---

## Phase 5B: SSO wiring and UI `INITIAL`

| | |
|---|---|
| **Owners** | devops, frontend-developer, test-engineer |
| **Parallel work** | Yes |
| **Dependencies** | 5A; Q15, Q23, Q27 defaults |

**Deliverables:** Entra app (authentication only); SWA auth config + routes (`/uploads/*` H/S, `/admin/*` S); `/.auth/me` provider, guards, login/logout, no-access pages, my-access page; mocked-auth tests; manual two-account checklist.

**Gate:** unauthenticated → login; roleless → no access; foreign tenant blocked; roles match the matrix; DB-down sign-in fails closed; no role switcher in prod.

---

## Phase 6: Security review `INITIAL`

| | |
|---|---|
| **Owner** | reviewer-qa-lead |
| **Dependencies** | 5B |

**Deliverables:** review report covering the repo, auth gating (all routes), identity keying and sentinel, database grants/DENYs/firewall, procedure guards (incl. races), pipelines (OIDC, approvals, bootstrap), Key Vault, linked auth, field-source rule in the UI.

**Gate:** no blocking issues. Accepted: synthetic data in the bundle; Phase 5 and 6 revocation latency; interim public SQL endpoint.

---

# LATER (Phases 7 to 9)

> Employee API, role-admin UI, upload-only employee database with change hash and auto delete/restore, network hardening, automated feed, reports. **Real employee data only after the 8B gate.**

---

## Phase 7: API stub, server-side RBAC, role-admin UI `LATER`

| | |
|---|---|
| **Owners** | backend, frontend, test-engineer, devops |
| **Parallel work** | Contracts first, then all in parallel |
| **Dependencies** | Phase 6; U2 verified; Q25, Q30, Q31, Q32 defaults |

**Deliverables:**
- `secureRoute` + DB role resolver.
- Employee routes on hardcoded data. **PUT app fields only; upload fields → 403 for all roles.**
- Admin routes + Admin UI (users, user detail with privileged-grant warning, role audit). **Single System Admin grants, no approval flow** (Q24, resolved).
- Frontend HTTP data source + `/api/me` provider.
- Test that every function uses `secureRoute`.

**Gate:**
- Viewer PUT → 403. H/S PUT of `salary`/`hireDate`/names/`employeeId` → 403. Editor PUT of `preferredName` → 200.
- Non-H/S never receive salary.
- Admin self-modification → 403. Last System Admin → 409. Non-S `/api/admin/*` → 403.
- Revoked user denied within the TTL. Full matrix passes.

**Key risks:** matrix drift; per-request role lookup load; privileged-grant misuse (audit + warning; alerting is backlog).

---

## Phase 8A: Employee DB, manual ingestion pipeline, change hash, audit `LATER`

| | |
|---|---|
| **Owners** | backend-api-developer, devops, test-engineer |
| **Parallel work** | devops (storage, Defender, queues, hash key) ∥ backend (migrations, pipeline) ∥ test-engineer (fixtures, golden hashes, integration) ∥ frontend (`/uploads` vs mocks) |
| **Dependencies** | Phase 7; defaults for Q14, Q16, Q38, Q41 (manual part), Q44, Q45 |

**Deliverables**
- **devops:** storage account (`uploads-raw`, `quarantine`, queues, lifecycle per Q39), Defender for Storage, Key Vault `upload-hash-key-v1`, MI roles, Azurite in CI.
- **backend:**
  - Migrations `V0100` (Employee incl. app fields, `UploadHash`/`Version`, `LastUploadBatchId`, `LastSeenUploadBatchId`, **`DeletionSource`, `DeletedByUploadBatchId`, `DeletedAtUtc`**), `V0101`, `V0110` (UploadBatch incl. **`Mode`, `RowsDeleted`, `RowsRestored`, `ActiveEmployeesAtPreview`, `DeletionConfirmationRequired`, `DeletionConfirmedCount`**; UploadRow), `V0111`.
  - **Ingestion pipeline for template EMP-v1:** CSV + server-side xlsx; limits; formula handling; match; HMAC hash (all upload fields) + field diff.
  - **Full-mode auto soft-delete of missing rows; auto-restore of reappearing deleted rows (either mode); delta never deletes.**
  - **Guards:** mandatory mode, partial-file check (< 50% of active → reject), typed confirmation above 2%/25 deletions.
  - Preview; one-transaction apply; change log against the batch; single-apply lock; superseded check; duplicate-file detection.
  - Upload routes (`mode` required on POST; `confirmDeletionCount` on apply); batch-changes report.
  - Manual delete/restore routes; PUT persists app fields with audit.
  - Synthetic seed as upload files (initial, changes, removals, reappearance).
- **test-engineer:**
  - Golden canonicalization/hash tests.
  - Integration covering insert/update/unchanged/**delete/restore**/rejected:
    - delete and restore rows logged with batch and Source;
    - delta file with missing rows deletes nothing;
    - undeclared mode → rejected; partial file → rejected;
    - deletions over threshold without/with wrong confirmation → 422, correct count → applied;
    - UI-deleted employee present in the next upload → restored;
    - all-or-nothing; superseded; concurrent apply; write-path ownership.
  - EICAR → quarantined.

**Gate:** all of the above green. On staging, the synthetic sequence (initial load → 3 changes → 5 removals → 2 reappear) produces exactly the expected INSERT / UPDATE / DELETE / RESTORE counts and change-log rows. 50k-row apply within target.

**Key risks:**
| Risk | Mitigation |
|---|---|
| **Accidental mass deletion** (partial or truncated file, wrong mode) | Mandatory mode, partial-file reject, typed confirmation, full deletion list, reversible via re-upload/restore |
| Formatting noise as changes | Canonicalization + golden tests |
| Hash leaking salary | HMAC, never exposed |
| Batch apply performance | Set-based apply, queue worker, load test |
| SWA body limit (U7) / `exceljs` (U8) / scan latency (U9) | SAS fallback / alternative parser / polling |

---

## Phase 8B: Upload UI, network hardening, real-data gate `LATER`

| | |
|---|---|
| **Owners** | frontend-developer, devops, test-engineer |
| **Parallel work** | Yes |
| **Dependencies** | 8A; **Q9, Q11, Q39 answered before real data** |

**Deliverables:**
- **frontend:** `/uploads` with template download, **required Full/Delta selector with an explanation**, pre-checks, status polling, **preview with "N will be soft-deleted" and "N will be restored" lists**, field diffs, errors, **typed deletion confirmation**, Apply/Cancel, history. Grid shows deleted rows (H/S, `includeDeleted`) with deletion-source badges.
- **devops:** VNet integration + private endpoints (SQL, Storage, Key Vault), public access off, in-network migration/db-ops path.
- **test-engineer:** Playwright e2e on staging (incl. confirmation flow and restore); Viewer/Editor blocked from `/uploads` and the APIs; network smoke tests.

**Gate:** end-to-end upload works on staging with private networking; **real data may be loaded only after this gate** and after Q9/Q11/Q39.

**Key risks:** private networking breaks pipelines (staging first); users choosing the wrong mode (required choice + explanation + partial-file guard).

---

## Phase 9: Automated feed + reports + production readiness `LATER`

**Why split into 9A and 9B:** adding the feed to the reports-and-readiness phase made Phase 9 too large for one gate. The two halves have different owners and risks: 9A is integration and infrastructure with unattended salary writes; 9B is read models, UI, and the final review. **9A comes first** so that the production-readiness review at the end of 9B covers the feed. Frontend and test work on reports can start during 9A against the contracts, because the backend effort in 9A is mostly the feed adapter.

### Phase 9A: Automated HR/payroll feed `LATER`

| | |
|---|---|
| **Owners** | devops-deployment-engineer, backend-api-developer, frontend-developer, test-engineer |
| **Parallel work** | devops (feed infra, external access, alerts) ∥ backend (feed adapter, thresholds, schedule monitor) ∥ frontend (held-batch view; **starts the 9B reports UI** vs contracts) ∥ test-engineer |
| **Dependencies** | 8B; **Q36 details (source system, delivery/auth, cadence, full-snapshot capability) answered**; Q41 feed thresholds default |

**Deliverables**
- **devops:** `feed.bicep`: `feed-inbox` (Defender scanning applies), Event Grid subscription, **user-assigned feed MI** (Reader on inbox, Contributor on quarantine/processed, Queue sender), DB user with EXECUTE on ingestion procs only; **write-only external access** (SFTP local user or create-only SAS, U11); alerts for missed delivery, Held, Quarantined, Rejected, Failed.
- **backend:** `sources/feed.ts`, `feed-intake.ts` (Event Grid), `feed-schedule-monitor.ts` (timer, `FEED_EXPECTED_CRON` + grace); **filename mode token must match `FEED_MODE`** or the batch is rejected; thresholds (0 rejects, deletions ≤ 2%, updates ≤ 10%) → auto-apply or `Held` with `HoldReasons`; duplicate-file auto-cancel; service `AppUser` (`V0300`).
- **frontend:** held-batch review (preview + hold reasons + Apply/Cancel); feed badges in history.
- **test-engineer:**
  - unattended Full run applies (incl. auto delete/restore);
  - more than 2% deletions → Held;
  - `_DELTA_` file under Full config → Rejected;
  - delta config + delta file → no deletions;
  - malicious file → Quarantined;
  - missed delivery → alert;
  - duplicate → Cancelled;
  - actor = feed service principal;
  - external writer can't read or delete.

**Gate:** two consecutive scheduled runs on staging behave correctly (apply, or hold with a correct reason); alerts fire.

**Key risks**
| Risk | Mitigation |
|---|---|
| **Bad feed file mass-deletes or mass-updates unattended** | Thresholds → Held, partial-file guard, mode token check, all-or-nothing, auto-restore on the next good file, alerts |
| Source system can't produce full snapshots | Configure Delta (no deletions); deletions then need manual Full uploads (Q36) |
| External access widens the attack surface | Write-only identity, malware scan, private processing, covered by the 9B review |
| Source system still unknown at 9A start | **Q36 blocks 9A**; 9B can proceed first if needed |

### Phase 9B: Reports and production readiness `LATER`

| | |
|---|---|
| **Owners** | backend-api-developer, frontend-developer, test-engineer, then reviewer-qa-lead |
| **Parallel work** | backend ∥ frontend ∥ test-engineer; reviewer last |
| **Dependencies** | 9A (or 8B if 9A is blocked by Q36, in which case the readiness review is repeated for the feed later); Q12, Q13, Q17, Q21 defaults |

**Deliverables:**
- **backend:** reports (history by employee/field and snapshot for V/E non-salary and H/S full; salary history H/S); **batch diff**; **deleted-by-upload**; server CSV; `AccessAuditLog`; **nightly hash integrity check**.
- **frontend:** `/reports`, batch diff page, access audit page, xlsx export (lazy `exceljs`), "changed by upload batch N" highlighting.
- **test-engineer:** seeded upload sequences (incl. deletes/restores) → exact report output per role; integrity check detects a direct-SQL change.
- **reviewer-qa-lead:** full production-readiness review **incl. the feed** (identity, external access, thresholds, alerts), ingestion security, mass-deletion safeguards, both audit trails, role administration, performance, runbooks, backups.

**Gate:** reviewer-qa-lead sign-off; 50k grid load p75 < 5 s.

**Key risks:** report/diff performance; salary leakage via reports (shared redaction + tests); `UploadRow` retention vs diffs (Q39).

---

## Parallelism Summary

| Phase | Can run in parallel | Must be sequential |
|---|---|---|
| 1 | n/a | architect only |
| 2 | test-engineer planning | scaffold first |
| 3 | test-engineer ∥ devops | gate check |
| 4 | devops ∥ frontend | Bicep before pipeline |
| 5A | devops ∥ backend ∥ test-engineer | staging deploy + bootstrap with approval |
| 5B | devops ∥ frontend ∥ test-engineer | real-account checklist last |
| 6 | fixes by several agents | review → fix → re-review |
| 7 | backend ∥ frontend ∥ test-engineer ∥ devops | contracts first |
| 8A | devops ∥ backend ∥ test-engineer ∥ frontend (upload UI vs mocks) | staging migrations with approval |
| 8B | frontend ∥ devops ∥ test-engineer | network cut-over with approval |
| 9A | devops ∥ backend ∥ test-engineer ∥ frontend (held view + **early 9B reports UI**) | external access setup with approval |
| 9B | backend ∥ frontend ∥ test-engineer | reviewer-qa-lead last |

---

## Beyond Phase 9: Backlog

| Item | Notes |
|---|---|
| Admin UI for custom fields | Registry source → database; source/hash-version handling |
| AG Grid Enterprise upgrade | Range/fill/paste, set filter, Excel export, master/detail, SSRM |
| **Alerts on privileged role grants** | Q24 resolved without a second approver; alerting deferred here |
| Four-eyes upload approval | Not required (Q35); possible later |
| Delta-file deletions | Explicit action column (e.g. `Action=DELETE`) in a future template version |
| Multiple feeds / per-source mappings | Template versions per source |
| Entra people-picker for role grants | Q25 |
| Access reviews / auto-deactivation | Q31 |
| Effective-dated compensation | Q9 |
| Maker-checker for salary changes | Would apply to batches with salary changes |
| Real-time change notifications | Web PubSub |
| Retention / erasure tooling; ledger tables | Q11, Q16, Q39 |
| Custom domain, observability dashboards, accessibility audit, localization, multi-currency | |

---

## Open Questions (roadmap view)

The full list, including resolved items, is in ARCHITECTURE.md Section 15. **Phase-blocking items:**

| Phase | # | Question |
|---|---|---|
| 4 | Q20 | Azure region / data residency (input) |
| 5A | Q26 | Bootstrap System Admin object IDs + second admin (input) |
| 8B (real-data gate) | Q9, Q11, Q39 | Salary semantics; audit retention/erasure; retention of upload files/snapshots |
| 9A | Q36 (details) | Feed source system, delivery/auth, cadence, format, full-snapshot capability |

Non-blocking items with defaults: Q12–Q17, Q19, Q21, Q23, Q25, Q27, Q28, Q30–Q32, Q38, Q41, Q44, **Q45 (new: keep manual UI delete/restore as an override that the next upload reverses?)**, R1, R2, R3 (5A/5B and 8A/8B and 9A/9B splits).
