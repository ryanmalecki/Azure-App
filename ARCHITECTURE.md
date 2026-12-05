# ARCHITECTURE.md: Employee Data Management App

| | |
|---|---|
| Status | **DRAFT for approval (Phase 1 gate), revision 5: Field Registry `systemClass` documented** |
| Owner | architect agent |
| Companion docs | [ROADMAP.md](./ROADMAP.md), [PHASE_PROMPTS.md](./PHASE_PROMPTS.md) |
| Last updated | 2026-12-04 |

> **Implementation gate.** No implementation work (Phase 2 onward) should start until the user has approved **Section 4 (Data Model, incl. 4.5 Uploads)** and **Section 8 (RBAC Matrix)**. No open question blocks Phase 2. Questions that block later phases are listed in [Section 15](#15-open-questions).

> **Revision history**
> - **Revision 2:** user→role assignments in Azure SQL, managed by System Admins. Entra does authentication only. Database and linked Function App moved to Phase 5.
> - **Revision 3:** System Admin = HR Admin + role management. Viewer exports and runs non-salary reports. Employees come only from uploads. Upload fields read-only in the grid. Row-level HMAC change hash.
> - **Revision 4:**
>   - **A row missing from a full upload auto-soft-deletes the employee**, and **a deleted employee who reappears is auto-restored**. Both are audited against the batch, shown in the preview, and protected by deletion thresholds.
>   - Every batch must declare **Full or Delta**.
>   - The upload template is fixed (Section 4.5.4).
>   - No second approver for privileged grants.
>   - No row-level scoping.
>   - **The automated feed moves into Phase 9** (9A feed, 9B reports + production readiness). Phase 10 is removed.
> - **Revision 5:** Field Registry `systemClass` (added in Phase 2 implementation) documented.

---

## Table of Contents

1. [Overview](#1-overview)
2. [Scope: Initial vs. Later](#2-scope-initial-vs-later)
3. [System Context](#3-system-context)
4. [Data Model](#4-data-model) (incl. [4.5 Uploads and change hash](#45-data-uploads-and-change-hash))
5. [Change-Tracking Decision](#5-change-tracking-decision)
6. [Database Decision](#6-database-decision)
7. [Hosting and Backend](#7-hosting-and-backend)
8. [RBAC Matrix and Enforcement](#8-rbac-matrix-and-enforcement)
9. [API Route List and Report Contracts](#9-api-route-list-and-report-contracts)
10. [Entra ID / SSO and Role Assignment Design](#10-entra-id--sso-and-role-assignment-design)
11. [Angular Architecture](#11-angular-architecture)
12. [AG Grid Strategy](#12-ag-grid-strategy)
13. [Repository Structure](#13-repository-structure)
14. [Security Considerations](#14-security-considerations)
15. [Open Questions](#15-open-questions)

---

## 1. Overview

A web app for HR staff to view employee records loaded from HR data uploads, and to maintain app-managed fields, in an Excel-like grid. It keeps a complete field-level audit trail, offers on-demand reports, uses Entra ID single sign-on, and enforces role-based access control on the server.

**Core requirements**

| # | Requirement | Where addressed |
|---|---|---|
| R1 | Employee records: employee ID, first name, last name, salary, hire date, plus extensible fields | Sections 4.1, 4.4 |
| R2 | Field-level change history (who, field, old value, new value, when) | Sections 4.2, 5 |
| R3 | On-demand reports, incl. upload reports | Sections 4.3, 9.3 |
| R4 | Microsoft Entra ID SSO | Section 10 |
| R5 | Server-side RBAC; user→role assignments in the database, managed by System Admin | Sections 8, 10 |
| R6 | AG Grid (Community) as the Excel-like UI | Section 12 |
| R7 | Data uploads: manual `.xlsx`/`.csv` (validate → preview → apply) and an automated Blob file-drop feed, on one ingestion pipeline. Employee ID is the match key. **Full uploads add, update, soft-delete (missing rows), and restore (reappearing rows)** | Section 4.5 |
| R8 | Change hash on specific fields, stored in a database column, to track what changed between uploads | Section 4.5.5 |

**Major decisions at a glance**

| Area | Decision |
|---|---|
| Frontend | Angular, standalone, lazy routes, **NgRx SignalStore** |
| Grid | **AG Grid Community**, client-side row model. **Upload-sourced columns read-only for every role**; only app-managed fields editable inline |
| Hosting | **SWA Standard × 2** (staging, production). No PR previews from Phase 5 |
| API | **Linked Function App from Phase 5** (Node 22/TS, managed identity), also hosting queue and Event Grid ingestion workers |
| Database | **Azure SQL**, Entra-only. Identity tables from Phase 5; employee + upload tables from Phase 8 |
| Change tracking | **Explicit `EmployeeChangeLog`**, linked to `UploadBatch` for upload-caused changes |
| Extensible fields | Developer-added columns + **Field Registry** (`source`, `sensitivity`, `systemClass` for system fields, `includeInUploadHash`) |
| Employee lifecycle | **Created, updated, soft-deleted, and restored only by Full uploads** (manual or feed). Delta uploads only add/update. UI delete/restore exists as a manual override that the next Full upload supersedes (Q45) |
| Ingestion | One pipeline: receive → scan → parse → validate → match → hash + diff → preview → apply (one transaction) → audit |
| Change hash | HMAC-SHA256 over a canonical serialization of **all upload-sourced fields** (Q33, resolved), stored on `Employee` |
| Auth / roles | SWA custom Entra provider (authentication only). Roles in SQL, managed by **a single System Admin per grant, audited, no second approver** (Q24, resolved) |
| Data visibility | **No row-level scoping**: every role sees all employees, filtered by field only (Q10, resolved) |

---

## 2. Scope: Initial vs. Later

| Phase | Title | Scope | Employee data | Database | Auth / roles |
|---|---|---|---|---|---|
| 1 | Architecture | **INITIAL** | n/a | n/a | n/a |
| 2 | Local frontend skeleton | **INITIAL** | Hardcoded synthetic (upload fields read-only, 2 app fields editable) | None | Hardcoded |
| 3 | Tests and CI | **INITIAL** | Hardcoded | None | Hardcoded |
| 4 | Deploy skeleton (staging + prod) | **INITIAL** | Hardcoded | None | None |
| 5 | SSO + DB roles (5A platform, 5B wiring) | **INITIAL** | Hardcoded | Identity tables | Entra + `rolesSource` → SQL |
| 6 | Security review | **INITIAL** | Hardcoded | Identity tables | as 5 |
| 7 | API stub, server RBAC, role-admin UI | LATER | Hardcoded via API | Identity tables | Roles re-read per request |
| 8 | Employee DB, **manual upload pipeline**, change hash, audit (8A), upload UI + network hardening (8B) | LATER | **SQL, loaded by manual upload** | + Employee, ChangeLog, UploadBatch, UploadRow | as 7 |
| 9 | **9A automated feed**, **9B reports + production readiness** | LATER | SQL, manual + feed | + AccessAuditLog | Feed MI as actor |

> **Synthetic data until the Phase 8B gate** (Q18, resolved). Field-level RBAC on employee data is cosmetic in Phases 2 to 7. Role assignments are real from Phase 5. Real employee data enters only through the upload pipeline after Phase 8B.

---

## 3. System Context

```mermaid
flowchart LR
    user["HR user (browser)"]
    hr["HR / payroll system<br/>(source TBD, Phase 9A)"]

    subgraph entra["Microsoft Entra ID (single tenant)"]
        appreg["App registration<br/>(authentication only)"]
        feedid["Feed managed identity (9A)"]
    end

    subgraph env["Per environment: staging and production"]
        subgraph swa["Azure Static Web Apps (Standard)"]
            static["Angular SPA"]
            authsvc["/.auth/* (custom AAD)"]
            rules["staticwebapp.config.json"]
        end
        func["Linked Function App<br/>HTTP API + rolesSource (5+)<br/>queue workers (8), feed intake + schedule monitor (9A)"]
        sql[("Azure SQL")]
        st[("Storage (8)<br/>uploads-raw, quarantine, queues<br/>feed-inbox (9A)")]
        def["Defender for Storage (8)"]
        kv["Key Vault (5)<br/>+ upload hash key (8)"]
        ai["Application Insights"]
    end

    gh["GitHub Actions"]

    user -->|HTTPS| rules
    rules --> static
    user -->|"/.auth/login/aad"| authsvc
    authsvc <-->|OIDC| appreg
    authsvc -->|rolesSource| func
    rules -->|"/api/*"| func
    func -->|MI| sql
    func -->|MI| st
    def -. scans .-> st
    func --> kv
    func --> ai
    hr -.->|"write-only file drop"| st
    feedid -.-> func
    gh --> swa
    gh --> func
    gh -->|migrations| sql
```

**Manual upload (8):** `POST /api/uploads` (file + **declared mode**) → `uploads-raw` → scan → queue → parse/validate/match/diff → `Previewed`, listing inserts, updates, **deletions**, and **restorations** → user applies (typed confirmation if deletions exceed the threshold) → one transaction → `Applied`.

**Feed (9A):** HR system writes `employees_FULL_<timestamp>.csv|xlsx` to `feed-inbox` → scan → Event Grid → same pipeline under the feed identity → auto-apply if thresholds pass, otherwise `Held`. A timer flags a **missed delivery** when no file arrives within the configured window.

---

## 4. Data Model

### 4.1 Entity-relationship diagram

```mermaid
erDiagram
    APP_USER ||--o{ USER_ROLE_ASSIGNMENT : "holds (5)"
    ROLE ||--o{ USER_ROLE_ASSIGNMENT : "assigned as (5)"
    APP_USER ||--o{ ROLE_ASSIGNMENT_AUDIT : "actor/target (5)"
    ROLE ||--o{ ROLE_ASSIGNMENT_AUDIT : "role (5)"
    APP_USER ||--o{ UPLOAD_BATCH : "submitted/applied by (8)"
    UPLOAD_BATCH ||--o{ UPLOAD_ROW : "contains (8)"
    UPLOAD_BATCH ||--o{ EMPLOYEE_CHANGE_LOG : "caused (8)"
    UPLOAD_BATCH |o--o{ EMPLOYEE : "last applied / deleted by (8)"
    EMPLOYEE ||--o{ EMPLOYEE_CHANGE_LOG : "every write appends (8)"
    APP_USER ||--o{ EMPLOYEE_CHANGE_LOG : "actor (8)"
    APP_USER ||--o{ ACCESS_AUDIT_LOG : "actor (9B)"

    APP_USER {
        int AppUserId PK
        uniqueidentifier TenantId "UK with EntraObjectId"
        uniqueidentifier EntraObjectId
        varchar PrincipalType "user | service"
        nvarchar SwaUserId "UK nullable"
        nvarchar Email
        nvarchar DisplayName
        bit IsActive
        datetime2 FirstSeenUtc
        datetime2 LastSeenUtc
        datetime2 CreatedAtUtc
    }

    ROLE {
        varchar RoleKey PK "viewer | editor | hr_admin | system_admin"
        nvarchar DisplayName
        nvarchar Description
    }

    USER_ROLE_ASSIGNMENT {
        int AppUserId PK "FK"
        varchar RoleKey PK "FK"
        datetime2 GrantedAtUtc
        int GrantedByAppUserId "FK nullable"
        nvarchar GrantedByLabel
    }

    ROLE_ASSIGNMENT_AUDIT {
        bigint AuditId PK "append-only"
        datetime2 OccurredAtUtc
        int ActorAppUserId "FK nullable"
        nvarchar ActorLabel
        int TargetAppUserId FK
        varchar RoleKey "FK nullable"
        varchar Action "GRANT | REVOKE | DEACTIVATE | REACTIVATE"
        varchar Source "AdminUI | Bootstrap | OpsScript"
        nvarchar Reason
        nvarchar CorrelationId
    }

    EMPLOYEE {
        nvarchar EmployeeId PK "from upload, uppercase, immutable"
        nvarchar FirstName "UPLOAD"
        nvarchar LastName "UPLOAD"
        decimal Salary "UPLOAD, 12-2, CHECK > 0, CONFIDENTIAL"
        date HireDate "UPLOAD"
        nvarchar PreferredName "APP sample"
        date NextReviewDate "APP sample"
        binary UploadHash "32 bytes HMAC, SYSTEM secret"
        tinyint UploadHashVersion
        bigint LastUploadBatchId "FK: last batch that changed or confirmed the row; SYSTEM lifecycle"
        bigint LastSeenUploadBatchId "FK: last FULL batch containing the row; not in registry"
        bit IsDeleted "soft delete; SYSTEM lifecycle"
        varchar DeletionSource "NULL | UI | Upload | Feed; SYSTEM lifecycle"
        bigint DeletedByUploadBatchId "FK nullable; SYSTEM lifecycle"
        datetime2 DeletedAtUtc "SYSTEM lifecycle"
        datetime2 CreatedAtUtc "SYSTEM audit"
        nvarchar CreatedBy "SYSTEM audit"
        datetime2 UpdatedAtUtc "SYSTEM audit"
        nvarchar UpdatedBy "SYSTEM audit"
        rowversion RowVer
    }

    EMPLOYEE_CHANGE_LOG {
        bigint ChangeId PK
        uniqueidentifier ChangeSetId
        nvarchar EmployeeId FK
        char Operation "C | U | D | R"
        nvarchar FieldKey
        nvarchar OldValue
        nvarchar NewValue
        datetime2 ChangedAtUtc
        int ActorAppUserId FK
        nvarchar ActorUpn
        nvarchar ActorRoles
        varchar Source "UI | Upload | Feed | Migration"
        bigint UploadBatchId "FK nullable"
        nvarchar Reason
        nvarchar CorrelationId
    }

    UPLOAD_BATCH {
        bigint UploadBatchId PK
        varchar Source "Manual | Feed"
        varchar Mode "Full | Delta, REQUIRED, declared"
        nvarchar FileName
        bigint FileSizeBytes
        binary FileSha256
        nvarchar BlobPath
        varchar TemplateVersion "EMP-v1"
        tinyint HashVersion
        int SubmittedByAppUserId FK
        int AppliedByAppUserId "FK nullable"
        varchar Status
        datetime2 ReceivedAtUtc
        datetime2 ValidatedAtUtc
        datetime2 AppliedAtUtc
        int ActiveEmployeesAtPreview "denominator for thresholds"
        int RowsTotal
        int RowsInserted
        int RowsUpdated
        int RowsUnchanged
        int RowsDeleted
        int RowsRestored
        int RowsRejected
        bit DeletionConfirmationRequired
        int DeletionConfirmedCount "typed by the applier, NULL if not required"
        nvarchar HoldReasons "JSON, feed"
        nvarchar ErrorSummary
        rowversion RowVer
    }

    UPLOAD_ROW {
        bigint UploadRowId PK
        bigint UploadBatchId FK
        int SourceRowNumber "NULL for DELETE rows"
        nvarchar EmployeeId
        varchar Action "INSERT | UPDATE | UNCHANGED | DELETE | RESTORE | REJECTED"
        nvarchar ChangedFieldKeys "JSON"
        binary IncomingHash
        binary PreviousHash
        nvarchar CanonicalValues "JSON, CONFIDENTIAL"
        nvarchar Errors "JSON, no values"
    }

    ACCESS_AUDIT_LOG {
        bigint AccessId PK
        datetime2 AccessedAtUtc
        int ActorAppUserId FK
        nvarchar ActorUpn
        nvarchar Action
        nvarchar EmployeeId
        nvarchar Parameters
        int RowCount
    }
```

**Notes: identity and roles (Phase 5).** These are unchanged:
- `AppUser` is keyed on `(tid, oid)`. `Role` is a lookup table equal to code `KNOWN_ROLES`.
- Assignments change only through stored procedures: System Admin only, no self-modification, never zero active System Admins. Each change writes an append-only audit row.
- `PrincipalType='service'` marks the feed identity, which can never hold roles.
- **Q24, resolved: no second approver.** A single System Admin can grant any role; the grant is audited.

**Notes: employee data (Phase 8)**
- **Employee ID** comes only from uploads. It's the match key, canonical uppercase `^[A-Z0-9-]{1,20}$`, and immutable (Q4, Q37).
- **Field source:** upload fields are written only by `ingestion/apply.ts`. App fields are written only by `PUT /api/employees/{id}` (`employee-writer.ts`). System fields are server-managed, and their visibility is set by their `systemClass` (Section 4.4).
- **Soft delete (revision 4).** `IsDeleted` is set either by a **Full upload in which the row is missing** (`DeletionSource='Upload'|'Feed'`, `DeletedByUploadBatchId` set), or by a manual UI delete (`DeletionSource='UI'`). **Revision 3's `MissingFromUploadSinceUtc` flag is removed, not repurposed:** the "missing" state is now the soft-deleted state, and `DeletionSource` plus `DeletedByUploadBatchId` record which batch caused it.
- **`LastSeenUploadBatchId`** is kept for diagnostics. It's **not a Field Registry entry**, so under deny-by-default it's never exposed by the API.
- Salary `decimal(12,2)`, `CHECK > 0`. It's required in the template (Section 4.5.4); the column stays nullable only for future non-upload records.
- Hard purge: none (Q16).

### 4.2 Change-log write rules

| Event | Rows written | Source / batch |
|---|---|---|
| Upload INSERT (new ID) | One `C` row per non-null field | `Upload`/`Feed` + `UploadBatchId` |
| Upload UPDATE | One `U` row per changed upload field | `Upload`/`Feed` + batch |
| Upload UNCHANGED (hash match) | None | n/a |
| **Upload DELETE** (Full mode, active employee missing from file) | One `D` row: `isDeleted` `false → true` | `Upload`/`Feed` + batch |
| **Upload RESTORE** (soft-deleted employee present in the file, either mode) | One `R` row: `isDeleted` `true → false`, **plus** a `U` row per upload field that differs | `Upload`/`Feed` + batch |
| Grid edit of an app field | One `U` row per changed field | `UI` |
| Manual UI delete / restore | `D` / `R` row on `isDeleted` | `UI` |

- Canonical values use the hash canonicalization (Section 4.5.5).
- **One transaction per applied batch** (inserts, updates, deletes, restores, change log, hashes, counts, status). One transaction per grid request.
- Write-path tests: only `ingestion/apply.ts` writes upload fields and upload-caused `IsDeleted`; only `employee-writer.ts` writes app fields and UI delete/restore.
- `DENY UPDATE, DELETE` on `EmployeeChangeLog`.
- Change-log rows are filtered by the same field permissions as the grid. A `FieldKey` of class `system.lifecycle` (e.g. `isDeleted`) is visible only to H/S.

**Indexes:** `EmployeeChangeLog (EmployeeId, ChangedAtUtc)`, `(FieldKey, ChangedAtUtc)`, `(EmployeeId, FieldKey, ChangedAtUtc DESC)`, `(UploadBatchId)`; `UploadRow (UploadBatchId, Action)`, `(UploadBatchId, EmployeeId)`; `Employee (IsDeleted)`.

### 4.3 Report read models

| Read model | Derived from | Roles |
|---|---|---|
| Change history by employee | `EmployeeChangeLog` | V E (non-salary) · H S |
| Change history by field | `EmployeeChangeLog` | V E (non-salary) · H S |
| Salary history | `EmployeeChangeLog` (`salary`) | H S |
| Point-in-time snapshot | Latest value per field ≤ `asOf`, excluding employees deleted at `asOf` | V E (non-salary) · H S |
| Role assignment history | `RoleAssignmentAudit` | S |
| Upload batch history | `UploadBatch` | H S |
| What changed in batch X | `EmployeeChangeLog WHERE UploadBatchId = X` + `UploadRow` (REJECTED) | H S |
| Diff between batches A and B | `UploadRow` A vs B: added / removed / changed (hash, else values) | H S |
| **Deleted by upload** | `Employee WHERE DeletionSource IN ('Upload','Feed')`, with batch | H S |

### 4.4 Extensible fields decision

The options table is unchanged from revision 3. **Decision: A, developer-added columns + Field Registry.** **Why:** rare changes, salary-grade permissions, and a versioned upload template and hash field set, all of which need reviewed code.

**Field Registry attributes** (source of truth: `packages/shared/src/fields/field-def.ts`):

```ts
type FieldSource      = 'upload' | 'app' | 'system';
type FieldSensitivity = 'internal' | 'confidential';
type SystemFieldClass = 'audit' | 'lifecycle' | 'secret';   // revision 5

interface FieldDef {
  key: string; label: string;
  dataType: 'string' | 'decimal' | 'date' | 'boolean';
  sensitivity: FieldSensitivity;
  source: FieldSource;
  systemClass?: SystemFieldClass;  // REQUIRED when source === 'system'
  includeInUploadHash?: boolean;   // default = (source === 'upload'); upload fields only (Q33: all upload fields)
  templateHeader?: string;         // exact header in template EMP-v1 (upload fields only)
  caseInsensitive?: boolean;
  scale?: number;
  requiredInUpload?: boolean;
  validators: ValidatorRef[];
}
```

**`systemClass` (added in the Phase 2 implementation).** `source` + `sensitivity` can't express the three different audiences that §8.3 gives server-managed fields, so system fields carry an explicit visibility class:

| `systemClass` | Meaning | Audience | Permission class |
|---|---|---|---|
| `audit` | Created/updated stamps | **Readable by all roles** | `system.audit` |
| `lifecycle` | Soft-delete state and upload-batch metadata | **HR Admin and System Admin only** | `system.lifecycle` |
| `secret` | Internal values such as the change hash | **Never exposed** through the API, UI, logs, or exports, to any role | `system.secret` |

**Permission class resolution** (`permission-matrix.ts`, `permissionClassOf`):
- upload/app fields → `<source>.<sensitivity>` (e.g. `upload.confidential`, `app.internal`);
- system fields → `system.<systemClass>`.

**A system field without `systemClass` resolves to no class and is denied to everyone.** `systemClass` is only consulted for `source === 'system'`; for upload/app fields, `sensitivity` decides.

**Registry content** (mirrors `packages/shared/src/fields/registry.ts`):

| Key | Source | System class | Template header | Hash | Sensitivity | Permission class |
|---|---|---|---|---|---|---|
| `employeeId` | upload (key) | n/a | `EmployeeId` | yes | internal | `upload.internal` |
| `firstName` | upload | n/a | `FirstName` | yes | internal | `upload.internal` |
| `lastName` | upload | n/a | `LastName` | yes | internal | `upload.internal` |
| `salary` | upload | n/a | `Salary` | yes | confidential | `upload.confidential` |
| `hireDate` | upload | n/a | `HireDate` | yes | internal | `upload.internal` |
| `preferredName` | app | n/a | n/a | no | internal | `app.internal` |
| `nextReviewDate` | app | n/a | n/a | no | internal | `app.internal` |
| `createdAtUtc`, `createdBy`, `updatedAtUtc`, `updatedBy` | system | **audit** | n/a | no | internal | `system.audit` |
| `isDeleted`, `deletionSource`, `deletedAtUtc`, `deletedByUploadBatchId`, `lastUploadBatchId` | system | **lifecycle** | n/a | no | internal | `system.lifecycle` |
| `uploadHash` | system | **secret** | n/a | no | confidential | `system.secret` |

**Rules (unit-tested):**
- Every entry declares `sensitivity` and `source`.
- **Every `source: 'system'` entry declares `systemClass`; otherwise it's denied to all roles.**
- An entry with no permission class is denied to all roles.
- Hash flags are allowed only on upload fields.
- Every upload field has a `templateHeader`.
- Changing hash fields or rules without bumping `HASH_VERSION` fails a test.
- Changing template headers without bumping `TemplateVersion` fails a test.

### 4.5 Data uploads and change hash

#### 4.5.1 Sources and the shared pipeline

| | Manual upload | Automated feed (generic Blob file drop) |
|---|---|---|
| Trigger | HR Admin or System Admin uploads in `/uploads` (Q35, resolved) | Source system writes a file to `feed-inbox` on a configurable schedule |
| Mode declaration | **Required radio choice, Full or Delta, no default** | Configured per feed (`FEED_MODE`) **and** a filename token `_FULL_`/`_DELTA_` that must agree, otherwise `Rejected` |
| Actor | Uploader; applier on apply (may be the same person, Q35) | Feed user-assigned MI (`AppUser`, `PrincipalType='service'`) |
| Apply | Human clicks Apply (typed confirmation above the deletion threshold) | Auto-apply if thresholds pass; otherwise `Held` for H/S review |
| Phase | **8** | **9A** (Q42, resolved) |

```mermaid
flowchart LR
    R["Receive<br/>raw blob, FileSha256,<br/>declared Mode"] --> S["Scan (Defender)"]
    S -- malicious --> Q["Quarantined"]
    S -- clean --> P["Parse (CSV / xlsx)"]
    P --> V["Validate<br/>template EMP-v1, types,<br/>duplicates, formula injection"]
    V --> M["Match on EmployeeId"]
    M --> H["Hash + diff<br/>INSERT / UPDATE / UNCHANGED<br/>RESTORE (deleted, present)<br/>DELETE (active, absent; Full only)"]
    H --> G["Guards<br/>partial-file check,<br/>deletion threshold"]
    G --> PV["Preview<br/>counts + lists of<br/>deletions and restorations"]
    PV -->|"manual: Apply (+ typed confirm if over threshold)<br/>feed: thresholds pass"| A["Apply in ONE transaction"]
    PV -->|"feed: threshold exceeded"| HD["Held"]
    A --> D["Applied + audit"]
```

#### 4.5.2 Batch lifecycle

`Received → Scanning → (Quarantined | Parsing) → (Rejected | Previewed) → [Held] → Applying → (Applied | Failed)`. A batch can also become `Cancelled` or `Superseded`.
- One batch applies at a time (`sp_getapplock`).
- Stale-preview check: apply is rejected (409, `Superseded`) if any batch was applied, or any manual delete/restore happened, after the preview.
- Duplicate file (same `FileSha256` as an applied batch): flagged in manual previews; feed batches are auto-cancelled.
- Parse/validate and apply run in queue-triggered workers. HTTP returns `202`.

#### 4.5.3 Policies: full vs. delta, deletion, restoration, guards

| Case | Policy |
|---|---|
| **Mode declaration** | Every batch declares `Full` or `Delta`. **An undeclared or contradictory mode means `Rejected`** (manual: no default selection; feed: config and filename token must agree) |
| **Full mode, active employee missing from file** | **`DELETE`: auto soft-delete** (`IsDeleted=1`, `DeletionSource='Upload'`/`'Feed'`, `DeletedByUploadBatchId`), logged `isDeleted false→true` against the batch (Q34, resolved) |
| **Delta mode, employee missing from file** | **Nothing happens.** Delta files never delete. (Deleting via delta, e.g. an explicit action column, is backlog) |
| **Soft-deleted employee present in file (either mode)** | **`RESTORE`: auto-restore**, logged `isDeleted true→false` plus any field changes against the batch (Q40, resolved). This applies whatever deleted the row (upload or UI) |
| **Partial-file guard (both sources)** | A Full batch whose valid rows are **fewer than 50% of currently active employees**, or that has zero rows, is `Rejected` as "looks partial; re-send or declare Delta". Doesn't apply to the very first load |
| **Manual deletion guard** | If deletions exceed **2% of active employees or 25 rows (whichever is smaller)**, Apply requires a **typed confirmation of the exact deletion count** (stored in `DeletionConfirmedCount`). The preview shows the full deletion list regardless |
| **Feed thresholds** (9A) | Auto-apply only if 0 rejected rows, deletions ≤ 2% of active employees, updates ≤ 10%. Otherwise `Held` + alert, with `HoldReasons` recorded (Q41, open on exact values) |
| **Preview content** | Summary counts (insert / update / unchanged / **delete** / **restore** / rejected), plus **"N employees will be soft-deleted"** and **"N employees will be restored"** banners, each with a full list (ID, name, last seen batch, and for restores, how and when the employee was deleted) |
| Partial failure | All-or-nothing: any `REJECTED` row → batch `Rejected` |
| Duplicate IDs in file | All affected rows `REJECTED` → batch rejected |
| Unknown columns | Ignored with a warning |
| Missing required columns | `Rejected` |
| Empty cell | null (an error for required fields) |
| Formula injection | Formula-leading text rejected. xlsx formula cells use the cached value with a warning (no cached value → rejected). `.xlsm` refused |
| Limits | 20 MB, 100k rows, 100 columns, xlsx uncompressed ≤ 200 MB |
| **Manual UI delete/restore vs. uploads** | Allowed for H/S as an override, **but the next upload is authoritative**: a UI-deleted employee still in the next file is restored (shown in the preview), and a UI-restored employee absent from the next Full file is deleted again (Q45) |

#### 4.5.4 Upload template `EMP-v1` (Q37, resolved)

Downloadable from `/api/uploads/template?format=csv|xlsx`. The headers are fixed; there are no aliases in v1.

| Column header (exact) | Field | Required | Format / rules |
|---|---|---|---|
| `EmployeeId` | `employeeId` | Yes | `^[A-Z0-9-]{1,20}$` after trim + uppercase; unique in file |
| `FirstName` | `firstName` | Yes | 1 to 100 characters after trim/NFC; no control or formula-leading characters |
| `LastName` | `lastName` | Yes | as `FirstName` |
| `Salary` | `salary` | Yes | Decimal > 0, ≤ 2 decimal places, ≤ 10,000,000; no currency symbols. Thousands separators accepted in text cells and stripped |
| `HireDate` | `hireDate` | Yes | `YYYY-MM-DD` (CSV/text cells); xlsx date cells accepted (date only, no time); ≥ 1900-01-01, ≤ today + 365 days |

- **CSV:** UTF-8 (BOM tolerated), comma delimiter, RFC 4180 quoting, a header row with exactly these headers (case-insensitive match, trimmed, any order).
- **xlsx:** worksheet `Employees`, headers in row 1. Other sheets (e.g. the template's `Instructions`) are ignored. `.xlsm`/`.xlsb` are refused.
- **Mode isn't a column.** It's declared at upload (manual) or by config + filename token (feed).
- **Feed filename convention:** `employees_FULL_YYYYMMDDTHHMMSSZ.csv` (or `.xlsx`; `_DELTA_` for delta).
- Adding an upload field means a new registry entry + migration + `TemplateVersion` bump (`EMP-v2`) + `HASH_VERSION` bump. The pipeline accepts the current template version and the one before it, during a transition window.

#### 4.5.5 Change hash design (Q33, resolved: all upload-sourced fields)

Unchanged from revision 3:
- **Fields:** all `source: 'upload'` fields (`employeeId`, `firstName`, `lastName`, `salary`, `hireDate`).
- **Canonicalization:** byte-wise key order. Strings NFC + trim + collapse internal whitespace, case preserved (employee ID uppercase). Empty = null. Decimals as decimals at registry scale (`85000.00`). Dates `YYYY-MM-DD` with no time-zone conversion. Booleans `true`/`false`.
- **Serialization:** `"v<N>\n"` + `key=<byteLength>:<value>\n` per field (`~` for null). UTF-8, no BOM.
- **Algorithm:** **HMAC-SHA256** with a per-environment Key Vault key (Q44 open, default HMAC), stored as `binary(32)`. The registry entry `uploadHash` has `systemClass: 'secret'`, so it's never exposed via API, UI, logs, or exports. An unsalted SHA-256 over salary is brute-forceable from visible fields.
- **Storage:** `Employee.UploadHash` + `UploadHashVersion`; `UploadRow.IncomingHash`/`PreviousHash`. No per-field hashes.
- **Use:** equal hash and version → `UNCHANGED` (fast skip). Otherwise a field diff writes change-log rows. The change log is authoritative. For `RESTORE`, the hash is compared as usual to decide which `U` rows accompany the `R` row.
- **Version change:** lazy rehash (Q38 open, default lazy).
- **Nightly integrity check (9B):** recompute vs stored hash to detect changes made outside the pipeline.

---

## 5. Change-Tracking Decision

| Criterion | Temporal tables | Explicit `EmployeeChangeLog` |
|---|---|---|
| Who | No (delete actor lost) | Yes, incl. feed service principal |
| Field-level old/new | No | Yes |
| Point-in-time | Excellent | Good |
| Bypass-proof | Yes | Write-path tests, grants, hash integrity check |
| Request context (source, batch) | No | Yes |

**Decision: explicit `EmployeeChangeLog`** with `Source` and `UploadBatchId`. Temporal tables remain optional (Q14).

---

## 6. Database Decision

| Criterion | **Azure SQL** | PostgreSQL Flexible | Cosmos DB | SWA Database Connections |
|---|---|---|---|---|
| Relational fit | Excellent | Excellent | Weak | n/a |
| 50k-row transactional apply | Yes (bulk copy/TVP) | Yes (`COPY`) | Per-partition | No |
| Stored procedures for invariants | Yes | Yes | Limited | No |
| Entra / MI | Yes | Yes | Yes | Yes |
| Status | GA | GA | GA | **Retired Nov 30, 2025** |

**Decision: Azure SQL**, Entra-only, one database per environment, from Phase 5. Production without auto-pause (Q19). Apply target: < 60 s for a 50k-row Full batch with about 5% changes (Phase 8A load test).

---

## 7. Hosting and Backend

### 7.1 Verdict

**SWA + linked Function App fits all requirements.** Linked apps support all trigger types (HTTP, queue, Event Grid, timer).

| Phase | Hosting additions |
|---|---|
| 4 | SWA Standard × 2, static, PR previews |
| 5 | Linked Function App (system MI), SQL, Key Vault, App Insights, GitHub OIDC. **PR previews off** (Q29, resolved) |
| 8 | Storage account (`uploads-raw`, `quarantine`, queues), **Defender for Storage malware scanning**, Key Vault hash key; 8B: VNet + private endpoints (SQL, Storage, Key Vault) |
| **9A** | `feed-inbox` container, Event Grid subscription (scan result / blob created), **user-assigned feed MI**, write-only external access for the source system, timer for missed-delivery detection |

**Generic feed design (Q36: source system undecided).**
- **Delivery:** the source system writes **full-file CSV or xlsx in template `EMP-v1`** to `feed-inbox`, using the filename convention. Two options, chosen in Phase 9A once the source is known:
  - an **SFTP local user** on the storage account with **write-only** permission on `feed-inbox`;
  - a **create-only SAS** with expiry and rotation.

  The external writer never gets read or delete access.
- **Schedule:** configurable expected cadence (`FEED_EXPECTED_CRON`, e.g. daily by 06:00 UTC) plus a grace window. A timer function alerts if no file arrived in the window, and alerts on `Held`/`Quarantined`/`Rejected`/`Failed` batches.
- **Mode:** `FEED_MODE=Full` by default. A `_DELTA_` file under a Full configuration (or vice versa) is rejected.
- **To settle before 9A:** the source system, its auth capability (SFTP vs SAS vs other), cadence, file format, and whether it can produce full snapshots (Q36).

Unchanged: staging is a separate SWA resource; merge to `main` deploys to staging, with manual promotion to production; no App Service needed.

### 7.2 SWA tier

**Standard × 2 from Phase 4.** Standard is needed for custom auth, `rolesSource`, the linked backend, and the SLA.

### 7.3 API implementation conventions

- Functions v4 Node, TS strict, esbuild; problem+json errors; `mssql` + `@azure/identity`, with password auth refused in staging/prod.
- Migrations in `db/` from Phase 5.
- Upload endpoint: multipart streamed to Blob. **Fallback to a direct-to-Blob create-only SAS if the SWA proxy body limit is below 20 MB (U7).**
- Local dev: SWA CLI + Functions + SQL container + Azurite.

### 7.4 Testing in CI

| Layer | Approach |
|---|---|
| Unit | Fakes; canonicalization/hash golden files; parser fixtures; template header tests; **mode/guard logic** (partial-file, deletion threshold, delta never deletes); **registry rules incl. `systemClass` required for system fields** |
| Integration | SQL container + Azurite: insert/update/unchanged/**delete/restore**/rejected; all-or-nothing; change log linked to batch; typed-confirmation enforcement; superseded; concurrent apply; duplicate file; feed adapter (filename/mode checks, thresholds → Held) |
| Frontend | API mocked |
| Staging | Synthetic upload sequences (initial → changes → removals → reappearance); EICAR quarantine; feed drop (9A) |

---

## 8. RBAC Matrix and Enforcement

### 8.1 Principles

1. The API is the only real enforcement point; UI hiding is cosmetic.
2. Deny by default. That includes any field without a permission class, such as a system field missing `systemClass`.
3. Identity from `x-ms-client-principal`; roles from the database (≤ 60 s API cache). The feed MI holds no user role, only an ingestion capability.
4. Field-level checks on read and write. **Upload-sourced fields can't be written via the API by any role** (403 `upload_sourced_field`).
5. Multiple roles = union (Q22, resolved).
6. **No row-level scoping:** all roles see all employees, filtered by field only (Q10, resolved).
7. One matrix + registry in `packages/shared`. Field access is defined **per permission class** (`upload.*`, `app.*`, `system.<systemClass>`), never per individual field.

### 8.2 Roles

| Role | Summary |
|---|---|
| `viewer` | Read non-salary fields; export visible columns; non-salary reports |
| `editor` | As Viewer + edit app-managed internal fields |
| `hr_admin` | Everything employee-related: salary (read; changed via upload), uploads, delete/restore, all reports |
| `system_admin` | **Everything HR Admin has + role management**, admin area, role audit |

> **System Admin is the most privileged role.** Granting `system_admin` or `hr_admin` is a significant privilege action. **Q24, resolved: no second approver.** A single System Admin can grant any role (never to themselves, and never removing the last System Admin). The grant is audited, and the UI shows a privileged-grant warning. Alerting on privileged grants is in the backlog.

### 8.3 Field permissions

Legend: **R** read · **RW** edit in grid/API · **U** changed only via upload (H/S, through the `upload.manage` action; in code the field class is "read") · **—** hidden.

| Field | Source | Permission class | Viewer | Editor | HR Admin | System Admin |
|---|---|---|---|---|---|---|
| `employeeId`, `firstName`, `lastName`, `hireDate` | upload | `upload.internal` | R | R | R · U | R · U |
| `salary` | upload | `upload.confidential` | — | — | R · U | R · U |
| `preferredName`, `nextReviewDate` | app | `app.internal` | R | RW | RW | RW |
| `createdAtUtc`, `createdBy`, `updatedAtUtc`, `updatedBy` | system | **`system.audit`** | R | R | R | R |
| `isDeleted`, `deletionSource`, `deletedAtUtc`, `deletedByUploadBatchId`, `lastUploadBatchId` (and deleted rows via `includeDeleted`) | system | **`system.lifecycle`** | — | — | R | R |
| `uploadHash` | system | **`system.secret`** | — | — | — | — (never exposed through API, UI, logs, exports) |
| *Future app field, internal / confidential* | app | `app.internal` / `app.confidential` | R / — | RW / — | RW / RW | RW / RW |
| *Future upload field, internal / confidential* | upload | `upload.internal` / `upload.confidential` | R / — | R / — | R·U / R·U | R·U / R·U |
| *Future system field* | system | `system.audit` / `system.lifecycle` / `system.secret`, per its `systemClass` | per class | per class | per class | per class |
| *Unclassified field* (incl. a system field with no `systemClass`) | any | none | — | — | — | — |

**Q43, resolved:** System Admin's (and HR Admin's) salary "edit" means **through uploads**. **Nobody edits salary in the grid.** Upload-sourced fields are read-only inline for all roles (confirmed). What each role can edit inline:
- **Viewer:** nothing.
- **Editor:** app internal fields.
- **HR Admin and System Admin:** all app fields, plus manual delete/restore.

### 8.4 Action and report permissions

| Action / report | V | E | H | S |
|---|---|---|---|---|
| View grid (all employees, field-filtered) | ✓ | ✓ | ✓ | ✓ |
| Edit app-managed fields | ✗ | ✓ (internal) | ✓ | ✓ |
| Create / update / soft-delete / restore employees **via upload** | ✗ | ✗ | ✓ | ✓ |
| Manual soft-delete / restore (override, superseded by next upload) | ✗ | ✗ | ✓ | ✓ |
| Upload, preview, apply (incl. typed deletion confirmation), cancel; template download | ✗ | ✗ | ✓ | ✓ |
| Review / apply / cancel **Held feed batches** | ✗ | ✗ | ✓ | ✓ |
| Export visible columns | ✓ | ✓ | ✓ | ✓ |
| History by employee / field; snapshot | ✓ non-salary | ✓ non-salary | ✓ | ✓ |
| Salary history | ✗ | ✗ | ✓ | ✓ |
| Upload reports (history, batch changes, batch diff, deleted-by-upload) | ✗ | ✗ | ✓ | ✓ |
| Access audit log | ✗ | ✗ | ✓ | ✓ |
| Admin area; users; role audit | ✗ | ✗ | ✗ | ✓ |
| Grant / revoke roles; activate / deactivate users | ✗ | ✗ | ✗ | ✓ (not self; never removes the last System Admin; no second approver) |

### 8.5 Server-side enforcement pipeline

This is unchanged from revision 3, and the flowchart there still applies:
1. Edge role gate.
2. `secureRoute`: decode the principal.
3. Resolve the `AppUser` and load current roles from SQL (503 if the DB is unreachable).
4. Reject inactive or roleless callers (403 `no_access`), then check the action.
5. For writes: unknown field → 400; **any non-`app` field → 403 `upload_sourced_field`**; field not writable for the role → 403.
6. Validators (422); `If-Match` (428/412).
7. Transaction with change log.

Read projection uses `permissionClassOf(field)`. A field is included only if its class grants `read` or `write` to one of the caller's roles; `system.secret` fields are therefore never projected.

**Additions:** `POST /api/uploads/{id}/apply` returns **422 `deletion_confirmation_required`** if the batch requires confirmation and `confirmDeletionCount` is absent or ≠ `RowsDeleted`. The feed worker isn't an HTTP route; it runs under the feed MI with EXECUTE on ingestion procedures only. Test obligations now include delete/restore auditing and the typed-confirmation check.

### 8.6 Static route rules

`/unauthorized.html` anonymous · `/api/*` four roles · `/admin/*` `system_admin` · `/uploads/*` `hr_admin, system_admin` · `/*` four roles · 401 → login, 403 → `unauthorized.html`, SPA fallback.

---

## 9. API Route List and Report Contracts

### 9.1 Routes

| Method | Path | Purpose | Roles | Phase |
|---|---|---|---|---|
| POST | `/api/auth/roles` | `rolesSource` | (platform) | 5 |
| GET | `/api/health` | Liveness + DB (+ storage 8) | S | 5 |
| GET | `/api/me` | Identity, DB roles, permissions | V E H S | 7 |
| GET | `/api/metadata/fields` | Readable registry entries incl. `source`, `systemClass`, `canWrite` (never `secret` entries) | V E H S | 7 |
| GET | `/api/employees` | List (`includeDeleted` H/S) | V E H S | 7 |
| GET | `/api/employees/{id}` | Single + ETag | V E H S | 7 |
| PUT | `/api/employees/{id}` | App fields only; upload fields → 403 | E H S | 7 (audited 8) |
| DELETE | `/api/employees/{id}` | Manual soft delete (override) | H S | 8 |
| POST | `/api/employees/{id}/restore` | Manual restore (override) | H S | 8 |
| GET | `/api/uploads/template?format=csv\|xlsx` | Template `EMP-v1` | H S | 8 |
| POST | `/api/uploads` | Manual upload: file + **`mode` (required: `Full` \| `Delta`)**. `202` | H S | 8 |
| GET | `/api/uploads` | Batch list | H S | 8 |
| GET | `/api/uploads/{id}` | Status, counts (incl. **deleted/restored**), `deletionConfirmationRequired`, hold reasons | H S | 8 |
| GET | `/api/uploads/{id}/preview` | Row results `?action=INSERT\|UPDATE\|DELETE\|RESTORE\|REJECTED` | H S | 8 |
| POST | `/api/uploads/{id}/apply` | `If-Match`; body `{ confirmDeletionCount? }` (required when flagged). `202` | H S | 8 |
| POST | `/api/uploads/{id}/cancel` | Cancel previewed/held batch | H S | 8 |
| GET | `/api/reports/uploads/{id}/changes` | What changed in batch X | H S | 8 |
| GET | `/api/reports/uploads/diff?from&to` | Batch-to-batch diff | H S | 9B |
| GET | `/api/reports/employees/deleted-by-upload` | Upload-deleted employees with batch | H S | 9B |
| GET | `/api/reports/employees/{id}/history` | History by employee | V E H S | 9B |
| GET | `/api/reports/field-history` | History by field | V E H S | 9B |
| GET | `/api/reports/salary-history` | Salary history | H S | 9B |
| GET | `/api/reports/snapshot` | Point-in-time | V E H S | 9B |
| GET | `/api/admin/access-audit` | Sensitive-read log | H S | 9B |
| GET | `/api/admin/roles`, `/api/admin/users`, `/api/admin/users/{id}` | Role administration reads | S | 7 |
| PUT / DELETE | `/api/admin/users/{id}/roles/{roleKey}` | Grant / revoke (403 self; 409 last System Admin) | S | 7 |
| PATCH | `/api/admin/users/{id}` | Activate/deactivate | S | 7 |
| GET | `/api/admin/role-assignment-audit` | Role audit | S | 7 |
| (trigger) | queues `upload-process`, `upload-apply` | Workers | MI | 8 |
| (trigger) | Event Grid `feed-inbox`; timer `feed-schedule-monitor` | Feed intake, missed-delivery alert | feed MI | **9A** |
| (trigger) | timer `hash-integrity-check` | Nightly integrity | MI | 9B |

### 9.2 Core DTOs (changes from revision 3)

```ts
interface UploadBatchDto {
  uploadBatchId: string; source: 'Manual' | 'Feed'; mode: 'Full' | 'Delta';
  fileName: string; fileSizeBytes: number; fileSha256: string; templateVersion: string;
  status: 'Received' | 'Scanning' | 'Quarantined' | 'Parsing' | 'Rejected' | 'Previewed'
        | 'Held' | 'Applying' | 'Applied' | 'Failed' | 'Cancelled' | 'Superseded';
  submittedBy: string; appliedBy: string | null;
  receivedAtUtc: string; validatedAtUtc: string | null; appliedAtUtc: string | null;
  activeEmployeesAtPreview: number;
  counts: { total: number; inserted: number; updated: number; unchanged: number;
            deleted: number; restored: number; rejected: number };
  deletionConfirmationRequired: boolean;
  holdReasons: string[];                 // feed
  warnings: { code: string; message: string }[];
  duplicateOfBatchId: string | null;
  version: string;
}
interface UploadRowResultDto {
  sourceRowNumber: number | null; employeeId: string | null;
  action: 'INSERT' | 'UPDATE' | 'UNCHANGED' | 'DELETE' | 'RESTORE' | 'REJECTED';
  employeeName?: string;                 // for DELETE/RESTORE lists
  previouslyDeleted?: { source: 'UI' | 'Upload' | 'Feed'; atUtc: string; batchId?: string };
  changes?: { fieldKey: string; oldValue: string | null; newValue: string | null }[];
  errors?: { fieldKey: string | null; code: string; message: string }[];
}
// EmployeeDto: system.audit fields for all roles; system.lifecycle fields
// (isDeleted, deletionSource, deletedAtUtc, deletedByUploadBatchId, lastUploadBatchId) for H, S only;
// system.secret (uploadHash) never.
```

### 9.3 Report contracts

Envelope `ReportResult<T>` is unchanged. Item shapes are as in revision 3. Additions:
- *What changed in batch X* includes `DELETE`/`RESTORE` rows.
- *Deleted by upload*: `{ employeeId, employeeName, deletedAtUtc, deletedByUploadBatchId, source }`.
- *Batch diff*: `{ employeeId, change: 'ADDED' | 'REMOVED' | 'CHANGED', fields? }`.

---

## 10. Entra ID / SSO and Role Assignment Design

*Unchanged from revision 3 except where marked.*

- **10.1 Authentication:** SWA custom Entra provider, single tenant, MI federated credential (fallback: Key Vault secret). Entra holds no role data.
- **10.2 "Assignment required":** No by default (Q27 open).
- **10.3 Sign-in:** `rolesSource` checks `tid`, upserts by `(tid, oid)`, returns DB roles (`[]` for inactive or service principals). The sentinel `roles_unavailable` fails closed when the DB is unreachable.
- **10.4 Bootstrap:** GitHub Environment variables → `usp_BootstrapSystemAdmin`, only when zero System Admins exist; audited. The bootstrap admin gets salary access (Q26).
- **10.5 Managing assignments:** `db-ops.yml` in Phases 5 and 6, Admin UI from Phase 7. Rules: System Admin only, no self-modification, last System Admin protected, audited. **No second approver (Q24, resolved).** The feed service principal is created in **Phase 9A** (migration `V0300`) and can't hold roles.
- **10.6:** DB unreachable → fail closed, API returns 503.
- **10.7 Latency:** Phases 5 and 6: session lifetime. Phase 7+: data ≤ 60 s.
- **10.8:** No PR previews (Q29, resolved). Redirect URIs for staging + prod only.

---

## 11. Angular Architecture

- **11.1** Standalone, strict, `OnPush`/zoneless. Lazy routes `/employees`, `/uploads` (8B, H/S), `/reports` (9B), `/admin` (S).
- **11.2** NgRx SignalStore: `SessionStore`, `EmployeesStore`, `AdminUsersStore` (7), `UploadsStore` (8B), `ReportsStore` (9B).
- **11.3** Role provider: hardcoded (2 to 4) → `/.auth/me` (5, 6) → `/api/me` (7+). `canWrite` is false for non-`app` fields for all roles. `canRead` resolves via the permission class (incl. `system.<systemClass>`).
- **11.4** Hardcoded data source (2 to 6, incl. `preferredName`, `nextReviewDate`) → HTTP (7+).
- **11.5 Admin:** my access (5); users, user detail with privileged-grant warning, role audit (7); access audit (9B).
- **11.6 Uploads (8B; held feed batches 9A):**

| Page | Content |
|---|---|
| Upload | Template download; **mode selector (Full / Delta), required, no default, with an explanation ("Full: employees not in this file will be soft-deleted")**; file pre-checks (extension, size, exact headers) |
| Preview | Counts; **red banner "N employees will be soft-deleted"** with the full list; **"N employees will be restored"** with the list and previous deletion info; updates with field diffs; rejected rows with errors. **Apply** disabled while rejected rows exist. **If deletion confirmation is required: a text box "type N to confirm"** |
| Batch history | Source, mode, status, counts (incl. deleted/restored), actor; links to batch changes and diff (9B) |
| Held feed batches (9A) | Same preview + hold reasons; Apply/Cancel |

---

## 12. AG Grid Strategy

- **12.1 Row model:** client-side with paged loading. Move to Infinite at > about 150k rows / > 5 s / > about 300 MB. SSRM is Enterprise.
- **12.2 Columns:** hidden columns aren't created. Editable only when `source === 'app'`, the role can write, and the row isn't deleted. Upload columns read-only with a tooltip ("change via upload"). Deleted rows are shown only for H/S with `?includeDeleted`, with a badge "deleted by upload batch N" or "deleted manually". (Lifecycle fields are `system.lifecycle`, so V/E never receive them.)
- **12.3 Validation:** grid inline for app fields (`preferredName` ≤ 100 chars, no formula characters; `nextReviewDate` ≥ hire date, ≤ today + 5 years). Upload validators per template `EMP-v1` run on the server (Phase 2 writes them in shared code, Phase 3 unit-tests them).
- **12.4** Dirty highlighting, batched save (Q17), `flashCells`, 412 reload; 9B "changed by upload batch N".
- **12.5 Export:** CSV for all roles (visible columns, escaping) from Phase 2; server CSV reports 9B; xlsx export 9B (lazy `exceljs`); **xlsx import server-side from Phase 8**. `system.secret` fields are never exportable.
- **12.6 Enterprise upgrade points:** SSRM, Excel export, range selection/fill handle, clipboard, set filter, grouping/pivot, master/detail, charts. Less pressing since upload fields are read-only (Q13).

---

## 13. Repository Structure

```text
/
├── apps/web, apps/api, packages/shared, e2e
├── db/
│   ├── migrations/
│   │   ├── V0001..V0003     # identity (5)
│   │   ├── V0100__employee.sql                 # (8) app fields, hash cols, DeletionSource, DeletedByUploadBatchId
│   │   ├── V0101__employee_change_log.sql      # (8)
│   │   ├── V0110__upload_batch_and_row.sql     # (8) Mode, RowsDeleted/Restored, confirmation cols
│   │   ├── V0111__ingestion_grants.sql         # (8)
│   │   ├── V0200__access_audit_log.sql         # (9B)
│   │   └── V0300__feed_principal.sql           # (9A)
│   ├── repeatable/, ops/, test/
│   └── seed/                # synthetic UPLOAD FILES: initial load, changes, removals, reappearance
├── infra/modules/
│   ├── static-web-app.bicep (4); monitoring, function-app, sql, key-vault, github-oidc (5)
│   ├── storage.bicep, defender-storage.bicep (8A); network.bicep (8B)
│   └── feed.bicep (9A): feed-inbox, Event Grid, feed MI, SFTP local user or SAS policy
├── .github/workflows/       # ci, deploy-swa, deploy-api, db-migrate, db-ops
└── docs/                    # adr, runbooks (upload, feed, bootstrap, break-glass), testing, reviews
```

**`apps/api/src/`:** `functions/` (auth-roles, health [5]; me, metadata, employees, admin-users [7]; uploads, upload-worker [8]; **feed-intake, feed-schedule-monitor [9A]**; reports, admin-audit, hash-integrity-check [9B]), `auth/`, `ingestion/` (`sources/manual.ts`, `sources/feed.ts` [9A], `parse/`, `template.ts` [EMP-v1], `validate.ts`, `match.ts`, `hash.ts`, `diff.ts`, **`guards.ts` [mode, partial-file, deletion threshold]**, `preview.ts`, `apply.ts`, `thresholds.ts` [9A]), `domain/`, `data/`, `http/`.

**`apps/web/src/app/features/`:** `employees/`, `uploads/` (8B; held batches 9A), `reports/` (9B), `admin/`.

### 13.3 `packages/shared/src/`

```text
packages/shared/src/
├── rbac/
│   ├── roles.ts
│   ├── permission-matrix.ts   # PermissionClass (upload.*, app.*, system.audit|lifecycle|secret),
│   │                          # FIELD_PERMISSION_MATRIX, permissionClassOf(), ACTION_PERMISSIONS
│   └── can.ts
├── fields/
│   ├── field-def.ts           # FieldDef, FieldSource, FieldSensitivity, SystemFieldClass
│   ├── registry.ts            # FIELD_REGISTRY (incl. systemClass on system fields), HASH_VERSION
│   ├── canonical.ts, hash-spec.ts
├── validation/
├── uploads/                   # template EMP-v1, limits, thresholds config, error codes
└── contracts/
```

---

## 14. Security Considerations

| Area | Control | Phase |
|---|---|---|
| Synthetic data only | Until the 8B gate | 2 to 8 |
| Role assignments real from Phase 5 | Entra-only SQL, procedures, audit, approvals | 5 |
| Privileged roles | System Admin = HR Admin + role management. Single-actor grants (Q24), audited, UI warning, alerting in backlog | 7 |
| Transport / CSP / headers | As revision 3 | 4 |
| Auth / API authorization | Sections 8, 10. Upload fields not writable via API. `system.secret` fields never projected | 5/7 |
| **Mass-deletion protection** | Mandatory Full/Delta declaration; delta never deletes; partial-file guard (< 50% of active → reject); manual typed confirmation above 2%/25; feed held above 2% deletions; full deletion list in the preview; every deletion audited and reversible by re-upload (auto-restore) or manual restore | 8 / 9A |
| Upload limits / parsing safety | 20 MB, 100k rows, 100 columns, zip-bomb guard, magic bytes, streaming parsers, no macros | 8 |
| Malware | Defender for Storage; process clean blobs only; quarantine + alert; EICAR test | 8 |
| Formula injection | Rejected on import; escaped on export | 8 / 2 |
| Upload data confidentiality | Private containers, MI-only, lifecycle per Q39; previews H/S only | 8 |
| Change hash | HMAC with Key Vault key; registry class `system.secret`; never exposed | 8 |
| **Feed identity and access** | User-assigned feed MI: Blob Data Reader on `feed-inbox`, Contributor on quarantine/processed, DB EXECUTE on ingestion procs only, no roles. External writer is write-only (SFTP local user or create-only SAS). Missed-delivery and held-batch alerts | 9A |
| Network | Interim public SQL (Entra-only) through Phase 8A; **8B private endpoints**. `feed-inbox` external path per the 9A decision (SFTP endpoint or SAS over HTTPS) | 5 → 8B → 9A |
| Integrity | Nightly hash integrity check | 9B |
| CI/CD | OIDC, environment-scoped, approvals, pinned actions | 3/5 |
| Logging / PII | No bodies, salary, file contents, cell values, or hashes | 5/8 |

---

## 15. Open Questions

### Resolved

| # | Resolution |
|---|---|
| Q1 | System Admin sees salary and has the same rights as HR Admin (via upload), plus role management |
| Q2 | Viewer can export visible columns and run non-salary reports; salary history H/S only |
| Q3 | Create/delete limited to HR Admin and System Admin (creation via upload) |
| Q4 | Employee ID comes only from uploads; match key; immutable |
| Q5–Q8 | Resolved in revision 2 (`rolesSource` in Phase 5; no P1 dependency; linked Function App from Phase 5; staging SWA) |
| Q10 | No row-level scoping; all roles see all employees, filtered by field |
| Q18 | Synthetic data only until the Phase 8 (8B) gate |
| Q22 | Multiple roles = union |
| Q24 | No second approver; a single System Admin can grant any role, audited; alerting in backlog |
| Q29 | Two SWA resources (staging, prod); no PR previews from Phase 5 |
| Q33 | Hash covers all upload-sourced fields |
| Q34 | **Changed:** a row missing from a **Full** upload auto-soft-deletes the employee, logged against the batch (`Source=Upload/Feed`). Safeguards: preview list + counts, manual typed confirmation above threshold, feed held above 2%, partial-file guard, mandatory mode declaration |
| Q35 | HR Admin and System Admin upload and apply; same person may do both |
| Q36 (design) | Generic Blob file drop: full-file CSV/xlsx in template EMP-v1, filename mode token, configurable schedule. **Source-system details remain open (below)** |
| Q37 | Fixed template EMP-v1 (Section 4.5.4): headers `EmployeeId, FirstName, LastName, Salary, HireDate`; ID `^[A-Z0-9-]{1,20}$`; dates `YYYY-MM-DD` |
| Q40 | **Changed:** a soft-deleted employee who reappears in an upload is auto-restored and audited against the batch; the preview shows "N employees will be restored". No manual create in the UI |
| Q42 | **Changed:** the automated feed moves into Phase 9 (sub-phase 9A); Phase 10 removed |
| Q43 | Salary "edit" for System Admin (and HR Admin) is via upload only; nobody edits salary in the grid; upload fields read-only inline for all roles |

### Still open

**Blocking** means the phase can't start without the answer (an input, not just a default).

| Phase | # | Question | Default | Blocking? |
|---|---|---|---|---|
| 4 | Q20 | Azure region / data residency | Chosen at Phase 4 | **Yes, input needed for Phase 4** |
| 4 | R1 | SWA password protection until 5B | Optional | No |
| 5A | Q26 | Bootstrap System Admin object ID per environment + second System Admin (they get salary access) | n/a | **Yes, input needed for 5A** |
| 5A | Q19 | Prod SQL without auto-pause; staging may pause | Yes | No |
| 5A | Q28 | Interim public SQL endpoint (Entra-only) until 8B | Yes | No |
| 5B | Q15 | Single tenant, no guests | Yes | No |
| 5B | Q27 | "Assignment required" | No | No |
| 5B | Q23 | Accept the role-change latency windows | Yes | No |
| 7 | Q25 | Users sign in once before being granted roles | Yes | No |
| 7 | Q30 | HR Admin can view users / role audit | No | No |
| 7 | Q31 | Stale-user flagging | Last-seen only | No |
| 7 | Q32 | Role-cache TTL | 60 s | No |
| 8A | Q38 | Rehash strategy on hash-version change | Lazy | No |
| 8A | Q44 | HMAC vs plain SHA-256 | HMAC | No |
| 8A | Q41 (manual part) | Manual deletion-confirmation threshold; partial-file threshold | 2% or 25 rows; < 50% → reject | No |
| 8A | Q45 | Keep manual UI delete/restore, given that the next upload is authoritative and will reverse it? | Keep as override; preview shows the reversal | No |
| 8A | Q14 | Temporal tables as defense-in-depth | No | No |
| 8A | Q16 | Hard purge | No | No |
| 8B (real-data gate) | Q9 | Salary basis/currency/effective dating | Annual, single currency | **Yes, before real data** |
| 8B (real-data gate) | Q11 | Audit retention, erasure, ledger | Indefinite, no ledger | **Yes, before real data** |
| 8B (real-data gate) | Q39 | Retention of raw files / `UploadRow` | 90 days / 13 months | **Yes, before real data** |
| 9A | Q36 (details) | Source system, its delivery/auth capability (SFTP vs SAS), cadence, xlsx vs CSV, and **can it produce full snapshots?** | Daily full CSV via write-only SFTP | **Yes, blocks 9A** |
| 9A | Q41 (feed part) | Feed auto-apply thresholds | 0 rejects; deletions ≤ 2%; updates ≤ 10% | No |
| 9B | Q12 | xlsx export | Yes | No |
| 9B | Q13 | Excel-like without Enterprise range/fill/paste | Yes | No |
| 9B | Q17 | Batched save vs autosave | Batched | No |
| 9B | Q21 | Log sensitive reads incl. upload previews | Yes | No |

### Unverified platform assumptions

U1 `rolesSource` timeout · U2 `x-ms-client-principal.userId` = `rolesSource` userId · U3 SWA session about 8 h · U4 Flex Consumption linkable · U5 `CREATE USER ... WITH SID` for MI · U6 non-200 `rolesSource` behavior · U7 SWA proxy body limit ≥ 20 MB · U8 `exceljs` health · U9 Defender scan-result delivery/latency · U10 Flex blob trigger requires Event Grid · U11 SFTP local users on Blob Storage support write-only (create) permission without read/list, sufficient for the feed writer; fallback is a create-only SAS.
