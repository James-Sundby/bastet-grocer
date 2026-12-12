-- Two private, receive-only topics per household. No row values in messages.
begin;
set local lock_timeout = '5s';

do $$
begin
    if exists (
        select 1 from pg_catalog.pg_publication_tables
        where pubname = 'supabase_realtime'
          and ((schemaname = 'public' and tablename in ('lists', 'items'))
            or (schemaname = 'realtime' and tablename = 'messages'))
    ) then
        raise exception 'Review unexpected membership in supabase_realtime before enabling Broadcast.';
    end if;
    if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is null
       or to_regprocedure('realtime.topic()') is null
       or not exists (select 1 from pg_catalog.pg_class
                       where oid = 'realtime.messages'::regclass and relrowsecurity) then
        raise exception 'Initialize Supabase Realtime with RLS before enabling private Broadcast.';
    end if;
    -- A second permissive policy is ORed with ours. Never remove or silently
    -- inherit an existing client policy from a different use of Realtime.
    if exists (
        select 1 from pg_catalog.pg_policy p, lateral unnest(p.polroles) r(role_id)
        where p.polrelid = 'realtime.messages'::regclass and p.polpermissive
          and case when r.role_id = 0 then true else
              pg_has_role('authenticated', r.role_id, 'MEMBER')
              or pg_has_role('anon', r.role_id, 'MEMBER') end
    ) then
        raise exception 'Review existing permissive Realtime client policies before continuing.';
    end if;
end $$;

-- Realtime checks synthetic rows on join, so do not require an event or
-- private flag on the probe row. Match both the requested and stored topic.
create policy bastet_receive_household_changes
on realtime.messages for select to authenticated
using (
    extension = 'broadcast'
    and topic = (select realtime.topic())
    and nullif(btrim((select public.current_user_id())), '') is not null
    and nullif(btrim((select public.current_org_id())), '') is not null
    and (select public.can_edit_current_org())
    and topic in (
        'bastet:lists:' || (select public.current_org_id()),
        'bastet:items:' || (select public.current_org_id())
    )
);

-- Only this trigger needs to send. Clients have no INSERT policy.
create function public.bastet_notify_household()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
    household text;
begin
    if tg_table_schema <> 'public' or tg_table_name not in ('lists', 'items') then
        raise exception 'Unexpected household notification source';
    end if;
    household := case when tg_op = 'DELETE' then old.org_id else new.org_id end;
    perform realtime.send('{}'::jsonb, 'changed',
        'bastet:' || tg_table_name || ':' || household, true);
    return null;
end $$;
revoke all on function public.bastet_notify_household() from public, anon, authenticated, service_role;

create trigger bastet_notify_lists after insert or update or delete on public.lists
for each row execute function public.bastet_notify_household();
create trigger bastet_notify_items after insert or update or delete on public.items
for each row execute function public.bastet_notify_household();
commit;
