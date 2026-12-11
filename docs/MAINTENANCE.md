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
- [ ] After dependency updates, run unit tests, lint, build and dependency audits before merging.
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
- [ ] Run local linting, unit tests, coverage and production build checks.
- [ ] Review full and production dependency security audits.
- [ ] Confirm all required GitHub status checks and CodeQL requirements are satisfied.
- [ ] Verify that the Vercel Preview uses development configuration.
- [ ] Smoke test affected application workflows in the preview.
- [ ] Create a fresh production backup before database migrations, if applicable.
- [ ] Review migration history and dry run; apply only intended migrations using the documented database workflow.

Local verification commands:

```cmd
npm ci --include=dev --include=optional
npm run lint
npm run test:coverage
npm run build
npm audit
npm audit --omit=dev
```

The coverage command also executes the unit test suite, so a separate `npm test` run is optional. The local production build may require development environment variables. Run the same checks after dependency upgrades or significant refactors. Add database, integration and end-to-end test commands when those suites have been implemented and verified.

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

The workflow in `.github/workflows/ci.yml` runs linting and unit tests with coverage on Linux using the Node.js version specified in `package.json`. Vercel independently performs the Next.js build and preview deployment. The CI workflow does not require application credentials or production database access.

Review official action releases when updating pinned dependencies:

- [actions/checkout releases](https://github.com/actions/checkout/releases)
- [actions/setup-node releases](https://github.com/actions/setup-node/releases)

Keep workflow permissions minimal. Review outside-contributor workflow approval settings, Vercel Git Fork Protection and preview environment isolation during periodic security reviews. Do not add production credentials to the CI workflow.

See [testing](TESTING.md), [database workflow](DATABASE.md) and [backup and recovery](BACKUP-AND-RECOVERY.md).
