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

Only if the local database needs to be recreated and all local data is disposable, run `npx supabase db reset` first (no remote flags). This deletes local data and reapplies migrations and configured seed data. A reset is not required for each test run. Retain the local configuration in `supabase/config.toml`.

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

## Remaining security verification

- Extend the tests when adding or tightening database rules and privileges.
- Test concurrent RPC calls using separate database sessions; sequential calls do not establish concurrency safety.
- Verify actual signed Clerk tokens and authorization through the Supabase HTTP API and Realtime.
- Check deployed response headers, cache behaviour, browser output encoding and dependency security.
- Evaluate a separate local-database CI job after the suite is stable. Keep the existing required JavaScript CI job name unchanged.

See [database development](DATABASE.md), [application testing](TESTING.md) and [maintenance](MAINTENANCE.md).

References: [Supabase database testing](https://supabase.com/docs/guides/database/postgres/testing-row-level-security), [CLI reference](https://supabase.com/docs/reference/cli/supabase-test), [pgTAP documentation](https://pgtap.org/documentation.html).
