# Database testing

Bastet Grocer uses pgTAP to verify PostgreSQL privileges, row-level security (RLS), constraints and RPC behaviour. These tests supplement Vitest's mocked service and utility tests; they do not depend on real Clerk accounts or hosted Supabase credentials.

## Local execution only

Use Node.js 24, the project's installed Supabase CLI, and Docker Desktop. These tests require a disposable local database with all repository migrations applied, including category reference data and privilege restrictions. Do not use a restored production database for routine tests.

From the repository root in Windows Command Prompt:

```cmd
npx supabase start
npx supabase status
npx supabase test db
```

If the local stack is already running, skip `start`. Check that the CLI's target is local. Supabase CLI v3 defaults to the local database for `test db`. Never pass `--remote`, a hosted project reference, a linked-project option or a remote database URL to database tests. Do not run these files in the hosted SQL editor.

Only if the local database needs to be recreated and all local data is disposable, run `npx supabase db reset` first (no remote flags). This deletes local data and reapplies migrations and configured seed data. A reset is not required for each test run. Retain the local configuration in `supabase/config.jsonc`.

For a shorter command, add this script to `package.json` if it is not already present:

```json
"test:db": "supabase test db"
```

Run `npm run test:db` if the script is configured. Keep database tests separate from `npm run verify` and `npm run verify:fix` so routine JavaScript verification does not require Docker. Run database tests whenever changing migrations, database access rules or RPC contracts.

## Test organization

| File | Assertions | Purpose |
| --- | ---: | --- |
| `supabase/tests/database/01_privileges.test.sql` | 48 | RLS enabled, table/column privileges, RPC execute grants, security-definer configuration, actual anonymous read/execute denial |
| `supabase/tests/database/02_authorization.test.sql` | 65 | Household and personal data isolation, admin/member restrictions, positive writes, cross-household RPC denial, last-list protection, cascade verification |
| `supabase/tests/database/03_business_rules.test.sql` | 60 | Quantity and text constraints, normalization, foreign keys, RPC results, default-list initialization, quantity boundaries and completion behaviour |
| `supabase/tests/database/04_write_privileges.test.sql` | 87 | Column-level grants, protected metadata, Quick Add RPC compatibility and category preference upserts |
| Total | 260 | Current test plan |

Each file begins a transaction, declares its test plan, sets up its own fictional data where necessary, runs assertions, calls `finish()` and rolls back. No test fixture is intended to persist. The CLI also manages pgTAP for the local test run. Do not add test fixtures to migrations or production seed data.

The tests use fictional Clerk-style `sub`, `org_id`, `org_role` and nested `o.id` / `o.rol` claims with `SET LOCAL ROLE authenticated` or `anon` and `SET LOCAL request.jwt.claims`. Fixture setup and final inspection are done as the database test runner, not as the application role. This simulates verified claims at the PostgreSQL boundary, not actual JWT signature verification or Clerk session creation.

The access tests distinguish two kinds of denial:

- Missing grants or rejected INSERT/UPDATE checks can raise `42501` (insufficient privilege).
- RLS can silently filter inaccessible rows from SELECT, UPDATE or DELETE. Assert zero affected rows, not merely that no exception was thrown. Positive assertions verify that intended operations really work. Final owner checks verify selected foreign rows are unchanged.

Business-rule tests check SQLSTATE for constraints and use exact messages for existing application RPC contracts where appropriate. Literal apostrophes and SQL/HTML-like text are tested as ordinary database values; this is not a browser XSS or HTTP SQL injection test.

## Current database behaviour

Shopping-list additions (including Quick Adds sent to a list) reject submitted quantities outside 1–99 and reject combined quantities above 99. An omitted quantity defaults to one; an explicit null is rejected. A successful addition to an existing item marks it incomplete; rejected additions leave quantity, note and completion unchanged. The existing category is preserved and an empty incoming note retains the existing note. Quantity changes return distinct missing/unavailable, minimum and maximum errors. Foreign records and missing records intentionally share the same unavailable error.

When changing these rules, update the migration, affected service contracts and corresponding assertions together. The write-privilege suite checks both effective grants and real writes as an authenticated administrator, including the merge-upsert shape used for category preferences. See [database development](DATABASE.md) for allowed columns.

## Interpreting results

With the current test plans, a successful run should report four files and 260 passing assertions (`Result: PASS`). Use the actual runner output as the source of truth as tests are added or changed. If a test fails, review its name, SQLSTATE and actual result. Preserve the output and investigate whether the existing schema, test expectation or local configuration is responsible before applying changes. If the CLI cannot find the tests or extension, check `supabase test db --help`, the working directory, and local stack status.

Run the suite against the current local migrations before relying on its results. A passing suite is evidence for the tested database behaviours, not a complete penetration test.

## Concurrent transaction tests

The separate concurrency runner uses real PostgreSQL transactions in independent sessions rather than sequential pgTAP calls. It requires the local Supabase Docker stack, Node.js and the Docker CLI, with all repository migrations applied. No additional npm package, hosted database URL, Clerk credentials or Next.js server is needed.

Use only a disposable local development database (not a restored production copy). Stop application activity against that database while testing. From the repository root:

```cmd
npx supabase status
node scripts/test-db-concurrency.mjs --local-disposable
```

If the stack is not running, start it with `npx supabase start`. Optionally add a convenience script using `npm pkg set "scripts.test:db:concurrency=node scripts/test-db-concurrency.mjs --local-disposable"`; then run `npm run test:db:concurrency`. This command does not replace `npm run test:db`. Keep both database commands separate from routine `npm run verify`.

The runner requires an explicit local-disposable flag, refuses a remote Docker endpoint or a `DOCKER_HOST` override, and checks the running `supabase_db_bastet-grocer` container name and Supabase PostgreSQL image. It pins the inspected container ID for the remainder of the run and connects to PostgreSQL through its Unix-domain socket inside the container. If the local project ID changes, review the expected container name in the runner; do not point it at a production or restore-test container. The runner does not accept connection strings, project references or arbitrary container arguments.

### Concurrency scenarios

| Scenario | Expected result |
| --- | --- |
| Two initializers for an empty household | Both return the same list ID; exactly one list exists |
| Two administrators delete different lists when only two exist | First deletion succeeds; second fails; one list remains |
| Two shopping item increments | Both updates are retained |
| Shopping item increments at 98 | First succeeds; second rejects; final quantity 99 |
| Shopping item decrements at 2 | First succeeds; second rejects; final quantity 1 |
| Two personal Quick Add increments | Both updates are retained |
| Quick Add increments at 98 | First succeeds; second rejects; final quantity 99 |
| Quick Add decrements at 2 | First succeeds; second rejects; final quantity 1 |
| Concurrent normalized shopping item additions | One row contains the combined quantity |
| Concurrent normalized Quick Add additions | One personal row contains the combined quantity |
| Quick Add transfer races a shopping item addition at the upper limit | Overflow rejects; winning quantity, note and category remain; personal Quick Add is unchanged |
| First initializer rolls back while the second waits | Second creates and returns the only persisted list |

For each case, session A performs a real RPC inside a transaction but does not commit immediately. Session B executes a second RPC under `authenticated` with fictional claims. An observer checks `pg_blocking_pids()` until PostgreSQL confirms B is waiting for A. Only then is A committed or rolled back. This verifies actual contention rather than relying on sleeps or assuming that two requests overlap. Expected business-rule rejections are checked for SQLSTATE `P0001` and the application error message; final committed rows are checked independently as the test runner. A missing lock observation is a failed scenario, not a pass.

Shopping-list races use different fictional household members; personal Quick Add races use two sessions for the same fictional user. The test does not verify JWT signatures, HTTP authorization, Realtime delivery or arbitrary transaction schedules.

### Fixture cleanup and troubleshooting

Because separate sessions must see committed fixtures, the runner cannot roll everything back in a single outer transaction. Each run generates unique synthetic household IDs, user IDs and row IDs. It attempts scoped cleanup on normal completion and handled failures and verifies zero remaining fixtures. No shared category data is changed. The run prints its unique `bgct_...` identifier; if the process is interrupted or Docker becomes unavailable, cleanup is not guaranteed. Inspect the fictional households and user IDs matching that exact run identifier on the disposable local database before removing any residual fixtures, or recreate the local database if all its contents are disposable. Never use a broad prefix deletion or run cleanup against hosted data.

A successful run reports 12 passed concurrency scenarios and `Committed test fixtures removed.` Failures return a nonzero exit code. A lock timeout, Docker failure or unexpected RPC response must be investigated; do not treat those failures as expected business-rule rejections. If the runner cannot find the container, check `docker ps` and `supabase/config.jsonc` rather than bypassing the local guard. PostgreSQL statements and idle transactions have bounded timeouts.

## Local HTTP API integration tests

The HTTP runner exercises the actual local Supabase gateway and PostgREST API with signed, short-lived synthetic authenticated tokens. Unlike pgTAP, it does not inject claims directly into the application database sessions. It requires the repository's installed Supabase CLI, Node.js, Docker and the disposable local stack with current migrations applied. No extra package, hosted URL, Clerk credentials or Next.js server is required.

```cmd
npx supabase status
node scripts/test-db-http.mjs --local-disposable
```

Optional npm script:

```cmd
npm pkg set "scripts.test:db:http=node scripts/test-db-http.mjs --local-disposable"
npm run test:db:http
```

Use only a disposable local database, never a restored production copy. The runner rejects non-local Docker endpoints and a `DOCKER_HOST` override, checks the project-specific database and Kong containers, verifies their shared Docker network and the gateway's IPv4 port 54321 binding, and accepts only the expected loopback API URL from local CLI status. It invokes the locally installed CLI in offline mode and does not accept supplied credentials, arbitrary URLs or container names. HTTP requests go to the fixed loopback endpoint without redirects. Local legacy `ANON_KEY` and `JWT_SECRET` are read in memory, checked for consistency, and not printed or saved. The authenticated tokens use HS256 and expire after 15 minutes; an expired token and a bad signature are generated for negative tests. If the CLI does not expose matching legacy local signing material or the gateway rejects synthetic tokens, stop and review the local configuration. Never substitute a hosted signing secret or weaken authentication to make the suite pass.

The positive authentication preflight reads the seeded dairy category before fixtures are committed. Tests then cover anonymous table/RPC denial, invalid and expired tokens, flat and nested household claims, unfiltered RLS-scoped reads, household and personal data isolation, no-household and unsupported-role behavior, allowed member mutations, list administration, final-list protection, foreign-row writes and RPCs, preference merge upserts, protected columns, default-list initialization, and Quick Add transfers. Denials verify HTTP status and PostgreSQL error code where applicable; RLS-filtered writes verify empty returned rows, not merely successful HTTP status. An independent PostgreSQL owner inspection checks final fixture values. This does not test Clerk's real token issuer, membership lifecycle or Realtime delivery.

The runner generates fictional `bght_...` identities and unique rows and removes fixtures scoped to those exact households and users on completion or handled failure. If interrupted or Docker becomes unavailable, cleanup is not guaranteed. Inspect the exact printed run ID before removing residual fixtures locally, or recreate the disposable database if all data can be discarded. A successful run reports 29 passed HTTP scenarios, zero failures and `Committed HTTP test fixtures removed.` Nonzero exit status indicates setup, scenario or cleanup failure. Preserve failed scenario names and status/code diagnostics, not credentials. Keep this command separate from routine JavaScript verification.

## Remaining security verification

- Extend the tests when adding or tightening database rules and privileges.
- Extend concurrent scenarios as new RPCs or transaction rules are introduced.
- Verify real Clerk-issued tokens and cross-household Realtime isolation; extend local HTTP scenarios as API contracts change.
- Check deployed response headers, cache behaviour, browser output encoding and dependency security.
- Evaluate a separate local-database CI job after the suite is stable. Keep the existing required JavaScript CI job name unchanged.

See [database development](DATABASE.md), [application testing](TESTING.md) and [maintenance](MAINTENANCE.md).

References: [PostgreSQL lock inspection](https://www.postgresql.org/docs/17/functions-info.html), [Docker contexts](https://docs.docker.com/engine/manage-resources/contexts/), [Supabase database testing](https://supabase.com/docs/guides/database/postgres/testing-row-level-security), [CLI reference](https://supabase.com/docs/reference/cli/supabase-test), [pgTAP documentation](https://pgtap.org/documentation.html).
