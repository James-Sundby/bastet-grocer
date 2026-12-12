-- Stop exposing DELETE keys. Older clients can still use REST and polling.
-- Keep this independent of the Broadcast prerequisites and other publications.
begin;
set local lock_timeout = '5s';

do $$
declare
    target regclass;
begin
    foreach target in array array['public.items'::regclass, 'public.lists'::regclass]
    loop
        if exists (
            select 1 from pg_catalog.pg_publication_rel r
            join pg_catalog.pg_publication p on p.oid = r.prpubid
            where p.pubname = 'supabase_realtime' and r.prrelid = target
        ) then
            execute format('alter publication supabase_realtime drop table %s', target);
        end if;
    end loop;

    -- Schema-wide and FOR ALL TABLES publications need operator review.
    if exists (
        select 1 from pg_catalog.pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public'
          and tablename in ('items', 'lists')
    ) then
        raise exception 'Grocery tables still published. Review schema or all-table publication membership.';
    end if;
end $$;
commit;
