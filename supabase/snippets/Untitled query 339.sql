SELECT
    c.relname AS table_name,
    has_table_privilege(
        'authenticated', c.oid, 'SELECT'
    ) AS can_select,
    has_table_privilege(
        'authenticated', c.oid, 'INSERT'
    ) AS can_insert,
    has_table_privilege(
        'authenticated', c.oid, 'UPDATE'
    ) AS can_update,
    has_any_column_privilege(
        'authenticated', c.oid, 'UPDATE'
    ) AS can_update_columns,
    has_table_privilege(
        'authenticated', c.oid, 'DELETE'
    ) AS can_delete
FROM pg_class c
JOIN pg_namespace n
    ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
    AND c.relkind IN ('r', 'p')
ORDER BY c.relname;