# Testing

Bastet Grocer uses Vitest for utility and mocked service unit tests, React Testing Library for React hook and component tests, and pgTAP for local database tests. Tests document expected behaviour and detect regressions during application changes, database migrations and dependency upgrades.

## Running tests

Run commands from the repository root with Node.js 24 and dependencies installed (`npm ci` as needed).

| Command | Purpose |
| --- | --- |
| `npm test` | Run the JavaScript and React test suites once |
| `npm run test:watch` | Run tests in watch mode during development |
| `npm test -- tests/unit/utils/listSelection.test.js` | Run an individual test file |
| `npm run test:coverage` | Run JavaScript and React tests and generate a coverage report |
| `npm run check` | Check linting, formatting and import organization without writing fixes |
| `npm run check:fix` | Apply safe Biome fixes, formatting and import organization |
| `npm run verify` | Run Biome checks, tests with coverage and the Next.js production build |
| `npm run verify:fix` | Apply safe Biome fixes, then run `verify` |
| `npm run build` | Verify the Next.js production build |
| `npx supabase test db` | Run local pgTAP database tests (Docker required) |
| `npm run test:db` | Run the same database tests if this npm script is configured |

Utility and mocked service tests run in Node. React tests use jsdom, a simulated browser DOM within Node. Neither requires Docker, a running Next.js server, Supabase credentials, Clerk sessions or live database access. The application build is a separate check and may require development environment variables. Run pgTAP separately using the instructions in [database testing](DATABASE-TESTING.md).

After manual testing with `npm run dev`, stop the development server and run:

```cmd
npm run verify:fix
git diff
```

Review the fixes before staging changes. Use `npm run verify` when source files should remain unchanged. The scripts stop at the first failed command; coverage already runs the full unit suite. To test the compiled application locally after a successful verification, run `npm run start` using development credentials and data. Do not run development and production-mode servers against the same build directory simultaneously.

## Organization

The root `vitest.config.mjs` configures Node as the default test environment, the `@` import alias, and discovery under `tests/unit/**/*.test.js` and `tests/react/**/*.test.{js,jsx}`. React tests opt into jsdom with `// @vitest-environment jsdom` at the top of each file.

```text
tests/
├── unit/
│   ├── services/
│   └── utils/
└── react/
    ├── setup.js
    ├── components/
    │   ├── confirmationAndRapidModal.test.jsx
    │   ├── feedbackStates.test.jsx
    │   ├── householdSessionGate.test.jsx
    │   ├── itemCard.test.jsx
    │   ├── itemCollections.test.jsx
    │   ├── itemEditorForm.test.jsx
    │   ├── rapidItemForm.test.jsx
    │   └── shoppingListManager.test.jsx
    ├── helpers/
    │   ├── collectionFixtures.js
    │   └── dialogFixtures.js
    └── hooks/
        ├── groceryPageHooks.test.js
        ├── useActiveGroceryList.test.js
        ├── useItemCategoryPreferences.test.js
        ├── usePendingOperations.test.js
        ├── useSelectedItem.test.js
        ├── useSupabaseClient.test.js
        └── useSyncedCollection.test.js
```

Test files mirror application functionality and use the `.test.js` suffix (or `.test.jsx` for React test files containing JSX). Keep test data fictional and do not include production records, real user identifiers, credentials or session tokens.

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

### React hook and component tests

React Testing Library mounts the actual hooks using `renderHook`, with jsdom providing the DOM. The shared `tests/react/setup.js` explicitly registers `cleanup` after each test because Vitest globals remain disabled. Import it in each React test file. Use `act` for hook actions that change state, `rerender` for changed props, and controlled promises for pending asynchronous operations. Selection, pending-operation and session-gate suites run under React Strict Mode; the synchronization suite also checks Strict Mode effect replay. Use `render` and role-based queries for components.

| Hook | Behaviour under test |
| --- | --- |
| `useSelectedItem` | Selection, toggling, refreshed rows, deleted rows, cancellation and stale edit completion |
| `usePendingOperations` | Rendered pending state, repeated-action protection, independent rows, collection reservations, scope changes and failure recovery |
| `useSyncedCollection` | Initial rows, load errors, manual refresh, stale responses, Realtime filters and changes, visibility/online polling, event cleanup and Strict Mode replay |
| `useActiveGroceryList` | Household scoping, requested-list selection, URL preservation and fallback, management permissions, mutations and stale navigation guards |
| `useShoppingListPage` | Scoped collection reads, completion counts, mutation refreshes, pending reservations, administrator-only removal, stale-edit versions, safe errors and list changes during writes |
| `useQuickAddPage` | User-scoped reads, saved versus updated feedback, selected-list targeting, duplicate-send protection, personal collection refreshes, stale user results and safe transfer errors |
| `useItemCategoryPreferences` | Preference precedence, administrator-only writes, input validation, redundant-write avoidance, polling and household isolation during reads and writes |
| `useSupabaseClient` | Client reuse, recreation on session or household change, scoped token callback, heartbeat configuration and token failure propagation |
| `HouseholdSessionGate` | Matching identity/session, supported roles, signed-out and unsupported-role alerts, loading variants, timeout, scope changes and timer cleanup |
| `useItemForm`, `RapidItemForm`, `ItemEditorForm` and `ItemSidebar` | Normalized submissions, quantity validation, manual category preferences, failed saves, pending operations, version timestamps, draft preservation and selection changes |
| `ItemCard`, `ItemFields` and `QuantityStepper` | Shopping and Quick Add variants, completion, quantity boundaries, optional controls, stale-edit timestamps and pending feedback |
| `ItemCardList` and `ItemTable` | Sorting, completion grouping, row-scoped pending state, edit selection, action columns and empty states |
| `ShoppingListManager` | Administrator/member controls, final-list protection, selection, creation, rename, deletion confirmation and pending or failed actions |
| `ConfirmationModal`, `RapidItemModal` and bulk-action buttons | Controlled dialog state, confirmation/cancellation, disabled actions, inline feedback, item entry and callback contracts |
| `GroceryPageSkeleton`, `PageLoadAlert`, `PageErrorFallback`, `SyncWarning` and `Toast` | Loading announcements, decorative layout structure, safe error messages, route logging, retry feedback, live regions and notification expiry |

Run only the React suites with `npm test -- tests/react`. The full `npm test` and `npm run test:coverage` commands include both Node and React tests. No separate CI job is needed for these tests. The test-only development dependencies are `@testing-library/react`, `@testing-library/dom` and `jsdom`; use the committed lockfile for repeatable installation. The Vitest configuration uses Vite 8’s existing Oxc transformer with the automatic React JSX runtime for application `.js` files under `app/components/`, `app/_features/` and `app/(pages)/`. It preserves source maps for coverage and does not change Next.js builds. React test files can use `.jsx` normally.

The session gate renders the actual skeleton and alert components with Clerk hooks mocked. Collection hook tests use the real refresh coordinator and subscription utility, controlled promises and a fake Realtime client; list service calls and Next.js navigation hooks are mocked for active-list tests. The tests inspect URL changes in jsdom and explicitly rerender; they do not establish Next.js router integration. Fake timers control session waits and polling without real delays. Do not fake the coordinator’s microtask queue. jsdom does not verify real browser layout, CSS breakpoints, live authentication or WebSocket delivery. Retain manual and end-to-end checks for those areas.

Page-level hook tests combine the real collection synchronization, pending-operation tracker and toast state with mocked service calls. Category preference tests use the real suggestion logic and refresh coordinator. The Supabase client hook tests mock the SDK factory and token helper to verify client identity and options; token refresh itself is covered by utility tests. These tests do not exercise actual HTTP requests, signed Clerk tokens or database authorization.

Form and item interaction tests use the actual components and form hook, with callback spies and controlled promises in place of database mutations. DOM events use Testing Library `fireEvent`; these verify event handling and rendered state, not full keyboard, pointer or native browser validation sequences. Retain browser tests for those behaviours.

Dialog tests use a scoped fixture for `showModal()` and `close()`, restoring the original DOM methods after each test. The fixture models open state and close events; it does not test native modal focus trapping, Escape defaults or `method="dialog"` form submission. Skeleton tests inspect the responsive markup and accessibility attributes, not actual viewport layout or animation. The page reload button is checked for availability; real reload recovery must be tested in a browser.

Use the Vitest runner output as the source of truth for test counts and results. Run the complete unit suite locally and in CI before merging.

## Coverage reporting

Bastet Grocer uses Vitest's V8 coverage provider to measure unit test coverage across application utilities (`app/_utils/`), database services (`app/_services/`) and all React hooks (`app/_hooks/`), plus selected session, item, modal, loading and feedback components. The explicit coverage inclusion list in `vitest.config.mjs` is authoritative. The report includes matching source files even if no test imports them.

Service coverage measures the JavaScript code exercised by mocked Supabase responses. It does not measure database constraints, RLS, RPC implementation or live API behaviour. All application hooks are included in coverage; component coverage remains limited to the explicitly included files. Expand component coverage when adding meaningful regression tests. Skeleton, alert, modal and feedback components are included in coverage reporting; their browser-specific behaviour still needs browser verification.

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

**No test files found:** check the configured paths and file suffixes. Node tests belong in `tests/unit/`; React tests belong in `tests/react/`.

**DOM unavailable:** check the jsdom environment comment and confirm that the test-only dependencies are installed using `npm ci --include=dev --include=optional`.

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
| Coverage reporting | Vitest | Implemented (utilities, services and selected React hooks/components) |
| React hooks | React Testing Library / Vitest / jsdom | All current hooks included; selection, pending operations, synchronization, forms, page mutations, preferences and client configuration covered |
| React components | React Testing Library / Vitest / jsdom | Session gate, grocery forms, cards, tables, list manager, dialogs, skeletons and feedback covered; expand to remaining interactive components as needed |
| Database functions, constraints and RLS | pgTAP / local Supabase | Implemented; verify against current local migrations |
| End-to-end application workflows | Playwright | Planned |
| Continuous integration and required checks | GitHub Actions | Implemented |

The GitHub Actions `Lint and Unit Tests` job should run `npm run check` and `npm run test:coverage`. Keep the required job name unchanged; Vercel independently checks the application build and preview.

Unit tests do not establish that database authorization is correct, that Clerk sessions behave as intended, or that complete application workflows work across devices. Database and end-to-end tests must use isolated development or disposable local environments, never the production database. In particular, future regression tests should cover first-time household initialization, cross-household isolation, Quick Add targeting after switching lists, remaining Realtime recovery edge cases, and browser integration for shared pending operations and synchronization.

See [maintenance](MAINTENANCE.md) for release checks, [database testing](DATABASE-TESTING.md) for pgTAP, and [database development](DATABASE.md) for environment isolation and migrations.
