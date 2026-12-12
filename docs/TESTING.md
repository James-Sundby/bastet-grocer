# Testing

Bastet Grocer uses Vitest for utility and mocked service unit tests, and pgTAP for local database tests. Tests document expected behaviour and detect regressions during application changes, database migrations and dependency upgrades.

## Running tests

Run commands from the repository root with Node.js 24 and dependencies installed (`npm ci` as needed).

| Command | Purpose |
| --- | --- |
| `npm test` | Run the unit test suite once |
| `npm run test:watch` | Run tests in watch mode during development |
| `npm test -- tests/unit/utils/listSelection.test.js` | Run an individual test file |
| `npm run test:coverage` | Run unit tests and generate a coverage report |
| `npm run check` | Check linting, formatting and import organization without writing fixes |
| `npm run check:fix` | Apply safe Biome fixes, formatting and import organization |
| `npm run verify` | Run Biome checks, unit tests with coverage and the Next.js production build |
| `npm run verify:fix` | Apply safe Biome fixes, then run `verify` |
| `npm run build` | Verify the Next.js production build |
| `npx supabase test db` | Run local pgTAP database tests (Docker required) |
| `npm run test:db` | Run the same database tests if this npm script is configured |

The current unit tests run in a Node environment and do not require Docker, a running Next.js server, Supabase credentials, Clerk sessions or live database access. The application build is a separate check and may require development environment variables. Run pgTAP separately using the instructions in [database testing](DATABASE-TESTING.md).

After manual testing with `npm run dev`, stop the development server and run:

```cmd
npm run verify:fix
git diff
```

Review the fixes before staging changes. Use `npm run verify` when source files should remain unchanged. The scripts stop at the first failed command; coverage already runs the full unit suite. To test the compiled application locally after a successful verification, run `npm run start` using development credentials and data. Do not run development and production-mode servers against the same build directory simultaneously.

## Organization

The root `vitest.config.mjs` configures the Node test environment, the `@` import alias and unit test discovery under `tests/unit/**/*.test.js`.

```text
tests/
└── unit/
    ├── services/
    │   ├── item-category-preference-service.test.js
    │   ├── item-service.test.js
    │   ├── list-service.test.js
    │   ├── quick-add-service.test.js
    │   └── supabaseMock.js
    └── utils/
        ├── errorHandling.test.js
        ├── householdPermissions.test.js
        ├── householdSession.test.js
        ├── itemCategory.test.js
        ├── itemForm.test.js
        ├── itemSorting.test.js
        ├── itemValidation.test.js
        ├── listSelection.test.js
        ├── listValidation.test.js
        ├── logger.test.js
        ├── pendingOperations.test.js
        ├── realtimeSubscription.test.js
        └── refreshCoordinator.test.js
```

Test files mirror application functionality and use the `.test.js` suffix. Keep test data fictional and do not include production records, real user identifiers, credentials or session tokens.

## Current unit test scope

| Utility | Behaviour under test |
| --- | --- |
| `errorHandling.js` | Allowlisted user-facing messages, permission failures, RPC recovery messages and safe fallbacks |
| `logger.js` | Sanitized diagnostics, error causes, warning/error severity, Realtime recovery events and logging failure isolation |
| `householdPermissions.js` | Administrator/member permissions and unsupported roles |
| `householdSession.js` | Clerk readiness, identity and session matching, supported roles, organization-scoped token retrieval, token expiration, concurrent request deduplication and missing-token failures |
| `itemCategory.js` | Name normalization, remembered preferences, keyword matching and category fallback |
| `itemForm.js` | Draft initialization, category resolution, field transformations and preserving input during submission |
| `itemSorting.js` | Name comparison and category ordering |
| `itemValidation.js` | Required fields, malformed payloads and field types, strict decimal quantities, categories, normalization and length limits |
| `listValidation.js` | Required text titles, trimming and length limits |
| `listSelection.js` | Active list selection, fallback behaviour and URL handling |
| `pendingOperations.js` | Synchronous reservations, repeated-action protection, independent rows and scopes, collection-wide locks and release after success or failure |
| `realtimeSubscription.js` | Subscription filters, channel replacement, SDK recovery grace period, retry backoff, offline/hidden-page deferral, failed removal, recovery event logging and stale callback protection |
| `refreshCoordinator.js` | Concurrent reads/writes, invalidation, stale responses, error handling and disposal |

### Mocked service tests

| Service | Behaviour under test |
| --- | --- |
| `item-service.js` | Household/list-scoped reads, row mapping, normalized RPC payloads, item edits, completion and quantity changes, bulk deletion, stale edits and database errors |
| `quick-add-service.js` | User-scoped reads, nullable field mapping, normalized mutation payloads, quantity and duplicate errors, stale edits and transfer to the selected shopping list |
| `list-service.js` | Household-scoped reads, creation and rename payloads, deletion RPC results, validation, errors and default-list initialization/disposal guards |
| `item-category-preference-service.js` | Household-scoped reads, normalized preference keys, composite upsert conflict target, returned fields, validation and database errors |

The shared `supabaseMock.js` provides mocked Supabase query builders. These tests verify JavaScript service behaviour without network access; they do not verify actual PostgreSQL constraints, RPC semantics or RLS policies.

Use the Vitest runner output as the source of truth for test counts and results. Run the complete unit suite locally and in CI before merging.

## Coverage reporting

Bastet Grocer uses Vitest's V8 coverage provider to measure unit test coverage across application utilities (`app/_utils/`) and database services (`app/_services/`). The report includes matching source files even if no test imports them.

Service coverage measures the JavaScript code exercised by mocked Supabase responses. It does not measure database constraints, RLS, RPC implementation or live API behaviour. Hook and component coverage is outside the current scope.

Generate a coverage report:

```cmd
npm run test:coverage
```

Coverage results are displayed in the terminal, and a
detailed HTML report is generated in `coverage/`.

On Windows, open the HTML report using:

```cmd
start coverage\index.html
```

The report includes:

- Statement coverage
- Branch coverage
- Function coverage
- Line coverage

Coverage reporting is used to identify untested behaviour
and meaningful gaps in the existing test suites.

There are currently no enforced minimum coverage thresholds.
The goal is to test meaningful application behaviour rather
than pursue an arbitrary coverage percentage.

Generated coverage reports are excluded from version control.

## Writing tests

- Test observable behaviour rather than private implementation details.
- Use `describe`, `it` and `expect`, with descriptive names and Arrange–Act–Assert where useful.
- Use `it.each` for equivalent input cases and boundary values.
- Include success, failure and edge cases, especially for validation and authorization logic.
- Use controlled promises for asynchronous race-condition tests instead of arbitrary delays.
- Keep tests independent and deterministic; restore mocks and avoid shared mutable fixtures.
- Reproduce bugs with regression tests before changing behaviour where practical.
- Follow the existing Biome formatting conventions.

Run tests during development and before merging. A failing test should be investigated rather than deleted or weakened merely to make the suite pass. Review coverage reports for important untested paths; a high coverage percentage is not proof of correctness.

## Manual error-recovery regression checks

Use the development environment for failure simulations. Confirm both `npm run dev` and a successful `npm run build` followed by `npm run start` behave correctly.

- [ ] Rename a grocery item or Quick Add to an existing name; verify the friendly toast, unchanged record and sanitized warning.
- [ ] Add to an existing Quick Add at quantity 99; verify the combined-quantity rejection and warning.
- [ ] Add to a shopping item at quantity 99, both directly and by sending a Quick Add; verify a clear rejection and no change to the stored item.
- [ ] Add more of an existing checked grocery item below the limit; verify it becomes unchecked.
- [ ] Verify normal item and list mutations still succeed.
- [ ] Verify stale edits produce a recovery message if a concurrent edit can be reproduced.
- [ ] Simulate an initial server-loading failure; verify the alert and manual **Try again** action after restoring normal behaviour.
- [ ] Simulate an unexpected rendering error; verify the route-level fallback and recovery.
- [ ] Verify authentication redirects and household setup, list navigation and direct page reloads.
- [ ] Check production-mode logs for unexpected prerender fetch rejections. Both authenticated data components use `connection()` to defer work until request time.
- [ ] Verify cross-tab synchronization and recovery after network interruption. Polling can mask Realtime failures; confirm prompt updates without relying on focus changes or a polling interval.
- [ ] Remove temporary error simulations and raw debug statements before verification and commit.

A manual retry reloads the current page and resets transient state. Ordinary synchronization errors retain their existing refresh recovery. Route boundaries do not handle all event-handler or layout errors.

## Manual synchronization and concurrency regression checks

Use development credentials and two browser windows with the same authorized household. Keep both windows visible. After making a change in one window, observe the receiving window without focusing it, refreshing it or waiting for polling. Network throttling can help expose pending mutation states. For actual network loss, use an offline profile that affects the relevant connection or disconnect the test device.

- [ ] Repeatedly tap the same mobile Quick Add or click its desktop equivalent while a request is pending; verify only one overlapping write is issued, then confirm a later intentional addition is allowed.
- [ ] Rapidly toggle the same shopping item or change its quantity; verify overlapping same-item actions are ignored rather than queued.
- [ ] Update different items in quick succession; verify independent row operations can complete.
- [ ] Attempt conflicting edit, add and bulk-clear actions while mutations are pending; verify appropriate controls are disabled and no overlapping writes are issued within that collection.
- [ ] Trigger a rejected mutation (for example, a duplicate name); verify controls are available afterward and the item remains consistent.
- [ ] Switch lists during a pending action, switch between mobile and desktop widths, and verify Quick Add targets the selected shopping list.
- [ ] With two visible windows, make changes to shopping lists and grocery items; verify prompt updates in the other window without manual refresh or waiting for the polling interval.
- [ ] Switch lists and navigate between pages; verify normal cleanup does not produce repeated Realtime errors or updates from obsolete subscriptions.
- [ ] Hide a tab, change data elsewhere and return; verify the current collection refreshes.
- [ ] Disconnect and reconnect the network; verify data is refreshed and later mutations from another window arrive promptly.
- [ ] Repeat the interruption; verify recovery does not produce a rapid stream of warnings or uncontrolled channel creation. Confirm `RECONNECTED` follows recoverable failures and later updates still arrive.
- [ ] Leave a visible window idle for at least 15 minutes in a compiled build. Check for recurring channel closures or token-expiration errors, then verify item and list updates still propagate.
- [ ] Return to a tab left in the background and verify data and subscriptions recover.
- [ ] Verify Quick Add and category preference data refresh on focus, visibility changes and their polling interval; they do not currently have dedicated Realtime subscriptions.
- [ ] Run `npm run verify:fix`, review the diff, and smoke test the built application using `npm run start`.

The pending-operation tracker is scoped to a mounted page hook. It is not a distributed lock across tabs, devices or users. A mutation reservation lasts through its awaited action (including the coordinator refresh for ordinary collection mutations); a Quick Add sent to a shopping list waits for the write without refreshing the unchanged Quick Add collection. A failed refresh may leave data stale. The automated utility tests verify controlled lifecycle behaviour, not actual browser integration, WebSocket delivery or database concurrency. Use browser integration tests and separate database sessions for those behaviours.

## Manual input-validation regression checks

- [ ] Create and edit shopping items and Quick Adds using quantities 1 and 99, including an ordinary typed decimal quantity and the mobile stepper.
- [ ] Confirm blank, zero, negative, fractional and out-of-range quantities cannot be submitted; scientific-notation strings such as `1e1` should not be accepted by the form.
- [ ] Confirm normal category suggestions, manual category overrides and remembered preferences continue working.
- [ ] Confirm whitespace trimming and existing item name, note and list title length limits work as before.
- [ ] Create and rename a shopping list with ordinary text; verify blank titles remain invalid.
- [ ] Complete and uncomplete grocery items, and verify new items start unchecked by default.

The service tests also verify malformed input is rejected before a Supabase query or RPC is called. Existing client text limits count UTF-16 code units, consistent with HTML `maxLength`; PostgreSQL `char_length` counts characters, so supplementary Unicode characters can reach the browser limit earlier. The application intentionally retains that conservative client limit. Numeric JavaScript values are validated by their actual integer value; only digit-only decimal strings (with optional surrounding whitespace) are accepted as strings. Leading zeros are permitted. The database remains authoritative for combined quantities and concurrent writes.

## Manual authentication and household initialization checks

Use development Clerk accounts and disposable households. The unit tests mock session state and database responses; they do not establish that live Clerk tokens, invitations or RLS policies work correctly.

- [ ] Sign in as a user with no active household. Verify household creation and selection are available.
- [ ] Create a new household through Clerk, finish the invitation step, and verify exactly one default Shopping List appears without repeated manual refreshes. Repeat from Quick Adds if possible.
- [ ] Join or select an existing household as a member. Verify list and item reads, adding, editing and checking off items work; administrator-only actions remain unavailable.
- [ ] Test an administrator account and confirm list management, deletion and category preference management still work.
- [ ] Switch between two authorized households, including while a list read is pending. Verify no stale household rows appear and the new household is correctly targeted. Already submitted requests may finish in their original scope.
- [ ] Sign out, then sign in as a different test user. Verify private data and Quick Adds do not carry over.
- [ ] If a server/client household mismatch persists, verify that after eight seconds the loading skeleton offers manual retry, and that matching session state restores the page. No automatic reload should occur.
- [ ] Verify both `npm run dev` and the compiled application (`npm run build`, then `npm run start`). Remove temporary simulations before committing.

The existing `ensure_default_list` RPC uses a per-household advisory lock. The local pgTAP suite checks sequential initialization and database authorization with simulated claims. Concurrent creation, actual signed JWT verification and live API/Realtime isolation require further integration tests.

## Troubleshooting

**No test files found:** check that files are named `*.test.js` and located under `tests/unit/` as required by the Vitest configuration.

**Rolldown native binding missing on Windows:** this has occurred after installing Vitest. Check the dependency tree and the platform-specific optional package. On Windows x64:

```cmd
npm ls vitest vite rolldown
npm ls @rolldown/binding-win32-x64-msvc
```

First try a clean install with the committed lockfile: `npm ci --include=dev --include=optional`. If the lockfile is missing the required native package, regenerate it deliberately on a feature branch, review the dependency changes and run the full verification suite before committing.

## Test layers and remaining coverage

| Layer | Tool | Status |
| --- | --- | --- |
| JavaScript unit tests | Vitest | Implemented |
| Mocked service unit tests | Vitest | Implemented; query contracts and success/failure paths covered |
| Coverage reporting | Vitest | Implemented (utilities and services) |
| React components and hooks | React Testing Library / Vitest | Planned |
| Database functions, constraints and RLS | pgTAP / local Supabase | Implemented; verify against current local migrations |
| End-to-end application workflows | Playwright | Planned |
| Continuous integration and required checks | GitHub Actions | Implemented |

The GitHub Actions `Lint and Unit Tests` job should run `npm run check` and `npm run test:coverage`. Keep the required job name unchanged; Vercel independently checks the application build and preview.

Unit tests do not establish that database authorization is correct, that Clerk sessions behave as intended, or that complete application workflows work across devices. Database and end-to-end tests must use isolated development or disposable local environments, never the production database. In particular, future regression tests should cover first-time household initialization, cross-household isolation, Quick Add targeting after switching lists, remaining Realtime recovery edge cases, and browser integration for shared pending operations and synchronization.

See [maintenance](MAINTENANCE.md) for release checks, [database testing](DATABASE-TESTING.md) for pgTAP, and [database development](DATABASE.md) for environment isolation and migrations.
