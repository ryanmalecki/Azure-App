# CI (`.github/workflows/ci.yml`)

Runs on pull requests targeting `main`, pushes to `main`, and manual dispatch.
The token is read-only (`contents: read`), no secrets are used, and all actions
are pinned to commit SHAs. A new push to a PR cancels that PR's in-progress run.

## Jobs

All jobs run in parallel. `ci-success` waits for all of them.

| Job | Timeout | What it does |
|---|---|---|
| `lint-typecheck` | 15 min | `npm ci`, `npm run lint`, `npm run typecheck` |
| `unit` | 15 min | `npm ci`, `npm test` (non-interactive unit tests) |
| `e2e` | 25 min | `npm ci`, restores cached Playwright browsers (keyed on the Playwright version in `package-lock.json`), installs Chromium + OS deps, `npm run e2e` (Playwright starts the app via `webServer`). On failure uploads `e2e/playwright-report/` and `e2e/test-results/` as the `playwright-report` artifact (7 days). |
| `build` | 15 min | `npm ci`, `npm run build`, then fails if `dist/web` contains `app-dev-role-switcher` (the dev role switcher must never ship) |
| `audit` | 10 min | `npm audit --omit=dev --audit-level=high`: high/critical advisories in shipped (non-dev) dependencies fail the build |
| `secrets-scan` | 10 min | Full-history checkout, downloads the checksum-verified gitleaks CLI (MIT), runs `gitleaks git --redact` |
| `integration` | 15 min | Placeholder `npm run test:integration`. Phase 5A replaces it with SQL Server container tests |
| `ci-success` | 5 min | Runs always; fails unless every job above succeeded. **This is the one required check.** |

## Make `ci-success` required

Requiring only `ci-success` means adding or renaming jobs later does not change
branch protection.

### In the GitHub UI

1. Repo → **Settings** → **Rules** → **Rulesets** → **New ruleset** → **New branch ruleset**.
2. Name: `main protection`. Enforcement status: **Active**.
3. Target branches → **Add target** → **Include default branch** (`main`).
4. Enable **Require a pull request before merging** (set required approvals to 0 for a solo repo, or 1+ with reviewers).
5. Enable **Require status checks to pass** → **Add checks** → `ci-success`
   (the check appears in the list after CI has run at least once; source: GitHub Actions).
   Optionally tick **Require branches to be up to date before merging**.
6. Enable **Block force pushes** and **Restrict deletions**. Save.

### Alternative: `gh api` (not run by CI or the agents)

```bash
gh api --method POST repos/ryanmalecki/Azure-App/rulesets \
  -H "Accept: application/vnd.github+json" \
  --input - <<'JSON'
{
  "name": "main protection",
  "target": "branch",
  "enforcement": "active",
  "conditions": { "ref_name": { "include": ["~DEFAULT_BRANCH"], "exclude": [] } },
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    { "type": "pull_request",
      "parameters": {
        "required_approving_review_count": 0,
        "dismiss_stale_reviews_on_push": true,
        "require_code_owner_review": false,
        "require_last_push_approval": false,
        "required_review_thread_resolution": false
      } },
    { "type": "required_status_checks",
      "parameters": {
        "strict_required_status_checks_policy": false,
        "required_status_checks": [
          { "context": "ci-success", "integration_id": 15368 }
        ]
      } }
  ]
}
JSON
```

`integration_id` 15368 is the GitHub Actions app, so only Actions can satisfy the check.
Rulesets on private repos need GitHub Pro/Team; public repos are free.

## Gate procedure (Phase 3: "a broken test blocks the PR")

1. After the ruleset is active, create a branch, e.g. `ci-gate-check`.
2. Break one unit test on purpose (e.g. change an expected value in a `*.spec.ts`).
3. Push and open a PR to `main`.
4. Confirm: `unit` fails, `ci-success` fails, and the PR shows
   "Merging is blocked" with `ci-success` as the failing required check.
5. Revert the change, push again. The new push cancels the old run; confirm
   `ci-success` passes and the merge button becomes available.
6. Close the PR without merging and delete the branch.

## Running the checks locally

```bash
export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"
nvm use                      # uses .nvmrc
npm ci

npm run lint
npm run typecheck
npm test
npx playwright install --with-deps chromium   # once per Playwright version
npm run e2e
npm run build && ! grep -rIl --fixed-strings app-dev-role-switcher dist/web
npm audit --omit=dev --audit-level=high
npm run test:integration
gitleaks git --redact --verbose .             # brew install gitleaks
```

On macOS, `npx playwright install chromium` is enough (`--with-deps` targets Linux).
