# Maintenance

Keep maintenance proportional to the size of the application. Backups are manual; no scheduled task is required. Run commands from a reviewed checkout with dependencies installed (`npm ci` as needed).

## Weekly

- [ ] Run `npm outdated`.
- [ ] Run `npm audit` and `npm audit --omit=dev`.
- [ ] Review Dependabot alerts and assess relevant vulnerabilities.
- [ ] Start Docker Desktop, run `npm run backup:db` and review the backup log and metadata.
- [ ] Review recent application errors and confirm core shopping workflows operate normally.

With successful weekly backups, up to a week of changes may be unrecoverable if the database is lost. Missed backups can extend that window; back up more often when data matters. Do not use `npm audit fix --force` as routine maintenance.

## Monthly

- [ ] Review dependency releases and plan upgrades on a feature branch.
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

## Before a production release

- [ ] Review changes and confirm the correct deployment targets.
- [ ] Run lint, build and all available automated tests.
- [ ] Create a fresh production backup before database migrations.
- [ ] Review migration history and dry run; apply only intended changes.
- [ ] Verify the production site: login, shopping lists, item changes, Quick Adds and synchronization.

Current commands:

```cmd
npm test
npm run lint
npm run build
npm audit
npm audit --omit=dev
```

Unit tests must pass before merging changes. Run the same checks after dependency upgrades or significant refactors. Add database, integration and end-to-end test commands when those suites have been implemented and verified. Required CI checks are a planned improvement, not assumed to be configured.

See [testing](TESTING.md), [database workflow](DATABASE.md) and [backup and recovery](BACKUP-AND-RECOVERY.md).
