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
- [ ] Review household isolation and authorization; review database authorization tests once implemented.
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
- [ ] Create a fresh production backup before database migrations, if applicable.
- [ ] Review migration history and dry run; apply only intended migrations using the documented database workflow.

Local verification commands:

```cmd
npm ci --include=dev --include=optional
npm run verify
npm audit
npm audit --omit=dev
```

After manual development testing, stop the dev server and use `npm run verify:fix` to apply safe Biome fixes before verification. Review the resulting diff. `npm run verify` does not apply source fixes. Both scripts stop at the first failed command; coverage already executes the unit suite. The local production build may require development environment variables. Run the same checks after dependency upgrades or significant refactors. Add database, integration and end-to-end test commands when those suites have been implemented and verified.

### After merging and deployment

- [ ] Confirm the Vercel production deployment succeeds.
- [ ] Confirm the post-merge GitHub Actions workflow succeeds.
- [ ] Verify authentication and household access.
- [ ] Verify shopping list creation and selection.
- [ ] Verify item creation, editing, completion and deletion.
- [ ] Verify Quick Add functionality.
- [ ] Verify synchronization and persistence.
- [ ] Review deployment and application errors.

Use an authorized household and temporary test items or lists when smoke testing production. Clean up test data afterward.

Database migrations remain a separate, manually controlled operation. Merging application changes does not automatically apply database migrations. Coordinate schema and application changes using the documented database workflow.

## Application diagnostics and recovery

Application services translate recognized database errors into actionable messages and preserve the original error through `Error.cause` where translated. The `app/_utils/errorHandling.js` utility controls recognized user-facing messages; `app/_utils/logger.js` emits structured, sanitized diagnostics using a fixed set of operation names.

Filter console output for `[Bastet Grocer]` when investigating a failure. Expected mutation rejections (such as duplicate names or recognized quantity limits) and Realtime `CLOSED`/`TIMED_OUT` statuses are warnings. Unexpected failures, recognized authentication or authorization failures and initial page-loading failures remain errors. A Realtime closure by itself does not identify its cause.

| Location | Where to inspect diagnostics |
| --- | --- |
| Local server (`npm run dev` or `npm run start`) | VS Code terminal |
| Client-side failures | Browser developer console; Next.js development tooling may also forward these to the terminal |
| Deployed server-side failures | Vercel runtime logs |
| Deployed client-side failures | Browser developer console; no centralized client log collection is configured |

The logger retains recognized error types, codes and allowlisted messages, with bounded sanitized causes. It does not intentionally record raw error messages, stacks, identifiers, tokens, item names, notes or request payloads. Framework-generated logs and development stack traces are separate from the custom logger and may contain additional information. Review all logs for sensitive data before sharing them. Unknown failures may have limited diagnostic detail; investigate locally with development data and remove any temporary raw logging before committing or deploying.

The Shopping List and Quick Add server components call `connection()` before authenticated data loading to avoid prerendering request-specific database queries. Their loading alerts and route error boundaries provide a manual **Try again** action that reloads the page. Normal synchronization retries remain separate. There is no automatic page-reload recovery.

During incident review, record the operation, safe error code, environment and reproducible steps. For repeated Realtime failures, verify cross-tab updates and distinguish them from polling before changing subscriptions. Do not change database permissions or suppress unknown errors merely to silence logs.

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

See [testing](TESTING.md), [database workflow](DATABASE.md) and [backup and recovery](BACKUP-AND-RECOVERY.md).
