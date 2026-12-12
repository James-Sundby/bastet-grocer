# Database backup and recovery

Backups are manually initiated. Run one at least weekly and immediately before production database changes. Keep backups outside the Git repository in private, preferably encrypted storage, with a separate secure copy. Never upload dumps to the public repository.

## Create a backup

Prerequisites: Docker Desktop running, repository dependencies installed, Supabase CLI authenticated, and `SUPABASE_PROD_PROJECT_REF` set in the private root `.env` file.

```cmd
npm run backup:db
```

The PowerShell script targets the configured production reference, not the linked project. An explicit `-ProjectRef` override is available for other projects. Always verify the target.

Default destination: `%USERPROFILE%\Bastet-Grocer-Backups`. Completed backups contain `roles.sql`, `schema.sql`, `data.sql`, `checksums.csv` and `metadata.json`. Incomplete backups retain the `.partial` suffix. Review `backup.log`, the exit code, source project metadata and file sizes. SHA-256 hashes detect subsequent file changes, not logical database consistency.

The data dump excludes `storage.buckets_vectors` and `storage.vector_indexes`, because they require permissions not available during the logical export. Bastet Grocer does not currently require these tables. Revisit the exclusions if the application starts using vector storage.

Do not change database schema during the backup. Roles, schema and data are exported separately; these files are not guaranteed to represent one atomic snapshot. The logical backup covers the application database, not a complete Clerk account/organization backup, all Supabase settings or Storage object files. Preserve Clerk configuration independently.

## Verify checksums (PowerShell)

Set `$BackupDir` to the actual completed backup directory, then:

```powershell
Import-Csv (Join-Path $BackupDir 'checksums.csv') | ForEach-Object {
    $Actual = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $BackupDir $_.File)).Hash
    if ($Actual -ne $_.Hash) {
        throw "Checksum mismatch: $($_.File)"
    }
    Write-Host "Verified $($_.File)"
}
```

## Recovery exercise

Perform this exercise quarterly or after significant backup procedure changes. Restore into a disposable local Supabase PostgreSQL instance, not production or the normal local project. Verify the backup checksums first.

Record the date, backup used, restore result and integrity checks privately. The last documented successful recovery exercise was December 10, 2026.

From the repository root in Windows CMD, stop the ordinary local stack (retain its volumes), then select a new, unused recovery directory outside the repository. Replace `UNIQUE` with a unique suffix and `YOUR_COMPLETED_BACKUP` with the actual backup directory name:

```cmd
npx supabase stop
set "RESTORE_DIR=%USERPROFILE%\Bastet-Grocer-Restore-Test-UNIQUE"
set "BACKUP_DIR=%USERPROFILE%\Bastet-Grocer-Backups\YOUR_COMPLETED_BACKUP"
mkdir "%RESTORE_DIR%"
npx supabase init --workdir "%RESTORE_DIR%"
```

Check the generated configuration: unique project ID, PostgreSQL major version 17, no application migrations and Clerk disabled. Use a compatible database version if the project version changes in the future. Do not expose the recovery database externally.

```cmd
npx supabase db start --workdir "%RESTORE_DIR%"
docker ps --format "table {{.Names}}\t{{.Image}}\t{{.Ports}}"
```

Set the variable to the actual newly created recovery container, not the normal local database. Confirm it is the isolated target before importing.

```cmd
set "RESTORE_CONTAINER=ACTUAL_RECOVERY_CONTAINER_NAME"
docker cp "%BACKUP_DIR%\roles.sql" "%RESTORE_CONTAINER%:/tmp/roles.sql"
docker cp "%BACKUP_DIR%\schema.sql" "%RESTORE_CONTAINER%:/tmp/schema.sql"
docker cp "%BACKUP_DIR%\data.sql" "%RESTORE_CONTAINER%:/tmp/data.sql"
docker exec -i %RESTORE_CONTAINER% psql -U postgres -d postgres --single-transaction --variable ON_ERROR_STOP=1 --file /tmp/roles.sql --file /tmp/schema.sql --command "SET session_replication_role = replica" --file /tmp/data.sql
echo %ERRORLEVEL%
```

Expected exit code: `0`. Stop and investigate if any command fails. The restore uses a transaction and temporarily suppresses ordinary triggers, so post-restore integrity checks are important. Do not disable additional safeguards to force a restore through.

## Verify recovered data

```cmd
docker exec -it %RESTORE_CONTAINER% psql -U postgres -d postgres
```

```sql
SELECT 'lists' AS table_name, count(*) AS row_count FROM public.lists
UNION ALL SELECT 'items', count(*) FROM public.items
UNION ALL SELECT 'quick_add_items', count(*) FROM public.quick_add_items
UNION ALL SELECT 'item_category_preferences', count(*) FROM public.item_category_preferences
UNION ALL SELECT 'item_categories', count(*) FROM public.item_categories;

SELECT count(*) AS orphaned_items
FROM public.items i
LEFT JOIN public.lists l ON l.id = i.list_id AND l.org_id = i.org_id
WHERE l.id IS NULL;

SELECT count(*) AS invalid_categories
FROM public.items i
LEFT JOIN public.item_categories c ON c.value = i.category
WHERE c.value IS NULL;

SELECT tablename, rowsecurity
FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;
```

Compare counts with the snapshot/export, not necessarily with live production. Expect zero orphaned items, zero invalid item categories and RLS enabled for all five application tables. Check the schema and additional relevant relationships, grants and authorization behavior as needed. These checks alone are not full authorization or disaster recovery tests. Exit using `\q`.

## Remove the recovery environment

Confirm `%RESTORE_DIR%` points to the temporary recovery project. The following command deletes that project's local database volumes; do not use it on the normal development instance.

```cmd
npx supabase stop --no-backup --workdir "%RESTORE_DIR%"
docker ps -a
docker volume ls
```

Confirm the recovery container and volumes are gone, remove the unused temporary configuration directory if desired, and restart ordinary local Supabase from the repository root with `npx supabase start`. Retain the original backup privately.

For a real production incident, stop writes as appropriate, identify the desired recovery point, preserve any remaining data, restore and validate in an isolated target first, then plan the production recovery/cutover and verify Clerk and application connectivity. Never blindly replay a dump into a populated production database.

See [maintenance](MAINTENANCE.md), [database development](DATABASE.md) and [database testing](DATABASE-TESTING.md).

[Supabase backup and restore guide](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)
