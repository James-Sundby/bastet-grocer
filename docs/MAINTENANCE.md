# Maintenance

Keep maintenance proportional to the size of the application. Backups are manual; no scheduled task is required. Run commands from a reviewed checkout using Node.js 24 with dependencies installed (`npm ci` as needed).

## Weekly

- [ ] Run `npm outdated`.
- [ ] Run `npm audit` and `npm audit --omit=dev`.
- [ ] Review Dependabot alerts and assess relevant vulnerabilities.
- [ ] Start Docker Desktop, run `npm run backup:db` and review the backup log and metadata.
- [ ] Review recent application errors and confirm core shopping workflows operate normally.

With successful weekly backups, up to a week of changes may be unrecoverable if the database is lost. Missed backups can extend that window; back up more often when data matters. Do not use `npm audit fix --force` as routine maintenance.

## Monthly

- [ ] Review dependency releases and plan upgrades on a feature branch.
- [ ] Review GitHub Actions dependency releases and update pinned
  commit references where appropriate. Verify the full commit SHA against the official release.
- [ ] Review recent CI workflow failures and recurring issues.
- [ ] After dependency updates, run `npm run verify` and dependency audits before merging.
- [ ] Review Vercel deployment errors, usage and environment settings.
- [ ] Review Supabase Advisors and project usage.
- [ ] Review Clerk authentication/organization settings and usage.
- [ ] Review backup storage and retention. Keep verified recent backups and a separate protected copy; remove obsolete or failed copies deliberately.
- [ ] Verify preview deployments use development configuration and obsolete previews are removed as appropriate.

## Quarterly

- [ ] Perform an isolated backup restoration exercise; record the date, result and any procedure changes.
- [ ] Review household isolation and authorization; run the local database authorization tests and review any gaps.
- [ ] Review GitHub branch protections, repository secrets and release workflow.
- [ ] Verify the documentation is still accurate.

## Release verification

### Before merging

- [ ] Review changes and confirm the correct deployment targets.
- [ ] Run `npm run verify` for linting, formatting, import organization, unit tests, coverage and production build checks.
- [ ] Review full and production dependency security audits.
- [ ] Confirm all required GitHub status checks and CodeQL requirements are satisfied.
- [ ] Verify that the Vercel Preview uses development configuration.
- [ ] Smoke test affected application workflows in the preview.
- [ ] For database changes, run `npx supabase test db` locally and verify the affected development database behaviour.
- [ ] Create a fresh production backup before database migrations, if applicable.
- [ ] Review migration history and dry run; apply only intended migrations using the documented database workflow.

Local verification commands:

```cmd
npm ci --include=dev --include=optional
npm run verify
npm audit
npm audit --omit=dev
```

After manual development testing, stop the dev server and use `npm run verify:fix` to apply safe Biome fixes before verification. Review the resulting diff. `npm run verify` does not apply source fixes. Both scripts stop at the first failed command; coverage already executes the unit suite. The local production build may require development environment variables. Run the same checks after dependency upgrades or significant refactors. Run `npx supabase test db` (or `npm run test:db` if configured) separately for database changes. See [database testing](DATABASE-TESTING.md).

### After merging and deployment

- [ ] Confirm the Vercel production deployment succeeds.
- [ ] Confirm the post-merge GitHub Actions workflow succeeds.
- [ ] Verify authentication and household access.
- [ ] Verify shopping list creation and selection.
- [ ] Verify item creation, editing, completion and deletion.
- [ ] Verify Quick Add functionality.
- [ ] Verify synchronization and persistence, including prompt cross-tab shopping-list updates and recovery after a connectivity interruption when relevant.
- [ ] Review deployment and application errors.

Use an authorized household and temporary test items or lists when smoke testing production. Clean up test data afterward.

Database migrations remain a separate, manually controlled operation. Merging application changes does not automatically apply database migrations. Coordinate schema and application changes using the documented database workflow.

## Application diagnostics and recovery

Application services translate recognized database errors into actionable messages and preserve the original error through `Error.cause` where translated. The `app/_utils/errorHandling.js` utility controls recognized user-facing messages; `app/_utils/logger.js` emits structured, sanitized diagnostics using a fixed set of operation names.

Filter console output for `[Bastet Grocer]` when investigating a failure. Expected mutation rejections (such as duplicate names or recognized quantity limits) and Realtime `CLOSED`/`TIMED_OUT` statuses are warnings. Unexpected failures, recognized authentication or authorization failures and initial page-loading failures remain errors. A Realtime closure by itself does not identify its cause. `CHANNEL_ERROR` is logged as an error; `RECONNECT_ATTEMPT` and `RECONNECTED` are informational events. Normal initial subscriptions and cleanup are not logged as recovery events. SDK-managed recovery may emit `RECONNECTED` without an application-managed reconnect attempt.

| Location | Where to inspect diagnostics |
| --- | --- |
| Local server (`npm run dev` or `npm run start`) | VS Code terminal |
| Client-side failures | Browser developer console; Next.js development tooling may also forward these to the terminal |
| Deployed server-side failures | Vercel runtime logs |
| Deployed client-side failures | Browser developer console; no centralized client log collection is configured |

The logger retains recognized error types, codes and allowlisted messages, with bounded sanitized causes. It does not intentionally record raw error messages, stacks, identifiers, tokens, item names, notes or request payloads. Framework-generated logs and development stack traces are separate from the custom logger and may contain additional information. Review all logs for sensitive data before sharing them. Unknown failures may have limited diagnostic detail; investigate locally with development data and remove any temporary raw logging before committing or deploying.

The Shopping List and Quick Add server components call `connection()` before authenticated data loading to avoid prerendering request-specific database queries. Their loading alerts and route error boundaries provide a manual **Try again** action that reloads the page. Normal synchronization retries remain separate. There is no automatic page-reload recovery.

During incident review, record the operation, safe error code, environment and reproducible steps. For repeated Realtime failures, verify cross-tab updates and distinguish them from polling before changing subscriptions. Do not change database permissions or suppress unknown errors merely to silence logs.

## Synchronization and concurrent operations

The page hooks share pending-operation state between their mobile and desktop views. Shopping item reservations are scoped to the household and selected list; Quick Add reservations are scoped to the user. Individual item mutations reserve that row, while creation (which may increment an existing row) and bulk deletion reserve the collection. Conflicting actions are ignored rather than queued. Independent rows can be updated concurrently. This is local application protection, not cross-device or database-level locking.

`app/_utils/realtimeSubscription.js` manages Realtime channels for household lists and shopping items. `app/_utils/refreshCoordinator.js` continues to manage reads, invalidation, mutation refreshes and stale responses. The subscription utility uses unique channel topics, ignores obsolete callbacks and cancels pending recovery when disposed.

| Condition | Recovery behaviour |
| --- | --- |
| Successful subscription or rejoin | Cancel pending recovery, reset backoff and refresh data |
| Unexpected `CLOSED` | Schedule replacement, starting at 2 seconds with backoff up to 30 seconds for repeated failures |
| `CHANNEL_ERROR`, `TIMED_OUT` or absent initial status | Allow a 30-second grace period for SDK recovery before replacement |
| Offline or hidden page | Defer application-managed connection attempts and regular polling; resume on return to an available page |
| Previous channel removal fails | Retry removal rather than accumulate replacement channels |
| Collection change or unmount | Dispose coordinator, clear timers, ignore stale callbacks and request channel removal |

The retry timings are not guaranteed reconnection times. Supabase may also perform its own internal recovery. The application refreshes on focus, visibility change, browser `online` and `pageshow` events when available. Household lists and shopping items have a 30-second polling fallback; Quick Adds and category preferences use 60-second polling without dedicated Realtime channels. Manual synchronization retry remains available.

### Investigating synchronization problems

1. Reproduce in the development environment with two visible browser windows. Check whether the receiving window updates promptly without changing focus or waiting for polling.
2. Filter the console for `[Bastet Grocer]` and inspect the operation and recognized status code. `CLOSED` or `TIMED_OUT` warnings during network loss can be expected; a sustained failure to recover is not.
3. Restore connectivity, verify refreshed data, then make a new change from the second window to confirm Realtime delivery.
4. If recovery repeatedly fails, inspect browser WebSocket activity, Supabase Realtime health and authorization in the correct environment. Avoid sharing request headers, tokens or raw payloads.
5. Compare `RECONNECT_ATTEMPT` and `RECONNECTED` events. Reproduce recurring failures with `npm run build` and `npm run start` to rule out development reloads.
6. Inspect WebSocket `system` errors in the existing connection’s response/message panel. Both shopping-list and item channels share a connection; a channel can close while heartbeats remain healthy. For token expiration errors, check the household token refresh helper and heartbeat configuration. Do not share authentication payloads, Clerk development-browser credentials or JWTs.
7. Check for repeated channel replacement or cleanup failures and reproduce with the smallest scenario before changing retry delays or permissions.

Polling can conceal a broken Realtime connection. Successful polling is not sufficient evidence that subscriptions work. No offline mutation queue, optimistic update mechanism, centralized connection monitor or distributed operation lock is implemented. A failed final channel removal may still need SDK cleanup; obsolete callbacks cannot update the current collection. See the manual synchronization checklist in [testing](TESTING.md) before releasing synchronization changes.

## Input validation

`app/_utils/itemValidation.js` normalizes item fields before shopping item and Quick Add writes. Quantities must be integer numbers or decimal digit strings in the range 1–99; boolean, array, hexadecimal, scientific-notation and other coercible string or object inputs are rejected. The number input retains its raw string until form validation. Item names and categories must be text, and notes may be omitted or null (normalized to empty text). List creation and rename use `app/_utils/listValidation.js`. Completion status must be a boolean when provided; creation defaults to unchecked when omitted. Category name-key normalization does not coerce non-text inputs into remembered preference keys.

Item name, note and title limits are 50, 120 and 50 UTF-16 code units respectively, matching browser `maxLength`. PostgreSQL character counts can differ for supplementary Unicode characters. Client validation is not a security boundary; database constraints, RLS and RPCs remain authoritative. See [database testing](DATABASE-TESTING.md) for the current combined-quantity and completion rules. New friendly validation messages are allowlisted; an invalid internal completion status is recorded as a sanitized error rather than displayed verbatim. See [testing](TESTING.md) for regression checks.

## Authentication and household initialization

The Shopping List and Quick Add server data components retain `connection()` and existing Clerk redirects for unauthenticated requests. A signed-in request with an unavailable Supabase token instead receives a recoverable loading alert. The shared client `HouseholdSessionGate` checks both Clerk auth and session readiness, matching user/organization IDs against the server props and matching the active session ID. Standard admin/member roles (with or without the `org:` prefix) are supported; other roles receive an access message rather than mounting grocery controls. This is a UI policy, not a replacement for RLS. The client content remounts on identity/session changes. An unresolved session wait shows a manual retry after eight seconds; there is no automatic reload. If readiness returns, content is rendered normally.

The browser Supabase client requests a Clerk session token with the intended `organizationId` and rejects unavailable tokens instead of falling back to anonymous requests. Tokens and household identifiers are not included in custom logs. Already submitted mutations may finish in the original household; stale coordinator results are ignored. The `household.session` operation records a sanitized timeout diagnostic.

### Realtime authentication

The browser Supabase client uses a 15-second Realtime heartbeat interval. `getHouseholdAccessToken()` checks the JWT expiration claim and requires more than 30 seconds of remaining validity. A cached token approaching expiration (or with an unreadable expiration) is refreshed using Clerk’s `skipCache: true` option. Missing tokens and replacement tokens without sufficient lifetime are rejected. In-flight token requests are shared only within the same session and household; the helper does not retain an additional token cache or deduplicate across tabs.

This configuration addresses recurring channel closures caused by expired JWTs. The expiration check controls refresh timing only; Supabase independently verifies the token signature and claims. Keep the short-lived token and household authorization model intact. Do not extend token lifetimes or weaken authorization merely to silence Realtime warnings.

Default list initialization remains a client-side collection operation, not a server render/prefetch write. `loadHouseholdLists` reads the household's lists, calls the existing `ensure_default_list` RPC only when empty and current, then re-reads the collection if still current. The RPC retains its database-side authorization and advisory lock. Do not create another default-list insertion path or loosen permissions to resolve a transient session error. Use the authentication checks in [testing](TESTING.md) to investigate new-household failures. Use local database tests for RLS and RPC behaviour. Actual signed Clerk sessions and concurrent database calls require separate integration testing.

## Branch protection

The `main` branch is protected by the active `Protect main` GitHub ruleset. Changes must be submitted through a pull request and satisfy the following requirements:

- The pull request branch must be up to date with `main`.
- The `Lint and Unit Tests` GitHub Actions status check must pass.
- The `Vercel` status check must pass.
- CodeQL scanning requirements must be satisfied. High or critical security alerts and error-level other alerts block merging under the configured thresholds.
- Pull request review conversations must be resolved.

Direct pushes, force pushes and branch deletion are restricted. Linear commit history is required. Squash merging is the preferred merge strategy; rebase merging is also compatible with linear history.

No approving reviews are required because the repository is maintained by a single developer. Administrators are not automatically exempt from the ruleset.

Do not disable branch protection to resolve routine workflow failures. Review the failed check, correct the issue on the feature branch and confirm the next run passes. Avoid CI skip markers and workflow path filters that prevent required checks from running. Review the ruleset before renaming a required workflow job or changing its integration.

## Continuous integration maintenance

The workflow in `.github/workflows/ci.yml` should run Biome checks (linting, formatting and import organization) and unit tests with coverage on Linux using the Node.js version specified in `package.json`. Vercel independently performs the Next.js build and preview deployment. The CI workflow does not require application credentials or production database access.

Keep the existing `Lint and Unit Tests` job name because it is a required status check. Use `npm run check` in the code-quality step, rather than `npm run lint`. Do not use the local `verify` script in CI unless the workflow is deliberately expanded to build the application with appropriate development configuration.

Review official action releases when updating pinned dependencies:

- [actions/checkout releases](https://github.com/actions/checkout/releases)
- [actions/setup-node releases](https://github.com/actions/setup-node/releases)

Keep workflow permissions minimal. Review outside-contributor workflow approval settings, Vercel Git Fork Protection and preview environment isolation during periodic security reviews. Do not add production credentials to the CI workflow.

See [testing](TESTING.md), [database testing](DATABASE-TESTING.md), [database workflow](DATABASE.md) and [backup and recovery](BACKUP-AND-RECOVERY.md).
