# Maintenance

Keep maintenance proportional to the size of the application. Backups are manual; no scheduled task is required. Run commands from a reviewed checkout with dependencies installed (`npm ci` as needed).

## Weekly

- [ ] Run `npm outdated`.
- [ ] Run `npm audit` and `npm audit --omit=dev`.
- [ ] Review Dependabot alerts and assess relevant vulnerabilities.
- [ ] Start Docker Desktop, run `npm run backup:db` and review the backup log and metadata.
- [ ] Review recent application errors and confirm core shopping workflows operate normally.

A weekly backup schedule can leave up to a week of changes unrecoverable if a backup is missed or the database is lost; back up more often when data matters. Do not use `npm audit fix --force` as routine maintenance.

## Monthly

- [ ] Review dependency releases and plan upgrades on a feature branch.
- [ ] Review Vercel deployment errors, usage and environment settings.
- [ ] Review Supabase Advisors and project usage.
- [ ] Review Clerk authentication/organization settings and usage.
- [ ] Review backup storage and retention. Keep verified recent backups and a separate protected copy; remove obsolete or failed copies deliberately.
- [ ] Verify preview deployments use development configuration and obsolete previews are removed as appropriate.

## Quarterly

- [ ] Perform an isolated backup restoration exercise; record the date, result and any procedure changes.
- [ ] Review database authorization tests and household isolation.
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
npm run lint
npm run build
```

Add unit, database and end-to-end test commands to this document once those suites have been implemented and verified. Required CI checks are a planned improvement, not assumed to be configured.

See [database workflow](DATABASE.md) and [backup and recovery](BACKUP-AND-RECOVERY.md).
