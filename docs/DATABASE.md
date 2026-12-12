# Database development

Bastet Grocer uses Supabase PostgreSQL for application data and Clerk for authentication. Row Level Security (RLS) and database functions enforce household and user boundaries. The public schema contains `lists`, `items`, `quick_add_items`, `item_category_preferences` and `item_categories`.

## Environments

| Environment | Database | Clerk |
| --- | --- | --- |
| Local database tests | Supabase in Docker | Simulated claims for pgTAP; no Clerk credentials needed |
| Local Next.js / Vercel Preview | Hosted development | Development |
| Vercel Production | Hosted production | Production |

Verify the deployment's actual environment variables before using it. Production and development should trust only their intended Clerk issuers. Never copy production records into the ordinary development database.

For local Next.js, set the development values in `.env`:

```dotenv
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_DEV_PROJECT_REF=
SUPABASE_PROD_PROJECT_REF=
```

The last two values are for maintenance, not browser use. Do not commit `.env`, credentials, database dumps or Supabase temporary files. Commit migrations, sanitized configuration and fictional seed data only.

## Local development

Prerequisites: Node.js 24, npm dependencies installed, Docker Desktop running and the repository's Supabase CLI.

```cmd
npm ci
npx supabase start
npx supabase status
npx supabase migration list
```

Use `npx supabase stop` to stop the local stack while retaining its data. For disposable local data only, `npx supabase db reset` recreates the database by replaying migrations. **Never add a remote target to a reset command.**

## Schema history

| Version | Purpose |
| --- | --- |
| 20261210181838 | Initial schema |
| 20261210182032 | Initial category reference data |
| 20261210200937 | Remove unnecessary administrative table privileges |

These migrations are recorded in production. The initial schema and category data were baselined using migration history repair. The privilege migration was applied normally. Do not repeat the initial history repair for routine deployments or edit previously applied migration files. Use the migration directory and target migration history as the source of truth for subsequent changes.

## Creating and releasing a migration

1. Create a feature branch and run `npx supabase migration new descriptive_name`.
2. Write the SQL in the generated migration file. Review constraints, grants, RLS and RPCs. Add or update pgTAP assertions for changed behaviour and permissions.
3. Apply locally using `npx supabase db reset` only if local data may be discarded. Run `npx supabase test db` against the local database, then verify the application with `npm run verify` and manual development testing. See [database testing](DATABASE-TESTING.md).
4. Set explicit project references in Windows Command Prompt (replace placeholders):

   ```cmd
   set "DEV_REF=YOUR_DEVELOPMENT_PROJECT_REF"
   set "PROD_REF=YOUR_PRODUCTION_PROJECT_REF"
   ```

   These shell variables are separate from `.env` and must be set for each new CMD session.
5. Inspect development history and dry-run the migration:

   ```cmd
   npx supabase migration list --remote=%DEV_REF%
   npx supabase db push --dry-run --remote=%DEV_REF%
   npx supabase db push --remote=%DEV_REF%
   ```

   Confirm the target and pending migration names before executing the last command. Verify development functionality and commit reviewed changes.
6. Before releasing to production, create a fresh backup (`npm run backup:db`), check compatibility with the currently deployed application, and inspect the production target and pending migrations:

   ```cmd
   npx supabase migration list --remote=%PROD_REF%
   npx supabase db push --dry-run --remote=%PROD_REF%
   ```

7. If the dry run lists only intended migrations, apply them deliberately:

   ```cmd
   npx supabase db push --remote=%PROD_REF%
   npx supabase migration list --remote=%PROD_REF%
   ```

8. Verify affected permissions, application operations and synchronization. Deploy the compatible application version as appropriate. Prefer backward-compatible changes when coordinating application and database releases.

Schema comparison: `npx supabase db diff --remote=%DEV_REF% --schema public` (or explicitly target production). Review output; do not execute it blindly. Schema diffs can contain redundant function and constraint definitions. A diff is not a complete security or data verification.

Production migration deployments are manual. A Git commit or ordinary Vercel deployment is not a database migration deployment unless migration automation is explicitly configured.

## Further reading

- [Supabase CLI reference](https://supabase.com/docs/reference/cli)
- [Backup and recovery](BACKUP-AND-RECOVERY.md)
- [Maintenance](MAINTENANCE.md)
- [Database testing](DATABASE-TESTING.md)
- [Application testing](TESTING.md)
