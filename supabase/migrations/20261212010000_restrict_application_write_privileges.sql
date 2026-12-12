-- Restrict application writes without changing existing service payloads.
begin;

revoke insert, update on table public.lists from authenticated;
grant insert (org_id, title) on table public.lists to authenticated;
grant update (title) on table public.lists to authenticated;

revoke insert, update on table public.quick_add_items from authenticated;
grant insert (user_id, name, name_key, quantity, category, note)
    on table public.quick_add_items to authenticated;
grant update (name, name_key, quantity, category, note)
    on table public.quick_add_items to authenticated;

-- PostgREST merge upserts assign every supplied column, including conflict keys.
-- Keep those assignments legal, but reject changes to the normalized identity.
revoke insert, update on table public.item_category_preferences from authenticated;
grant insert (org_id, name_key, category)
    on table public.item_category_preferences to authenticated;
grant update (org_id, name_key, category)
    on table public.item_category_preferences to authenticated;

create function public.protect_category_preference_identity()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
    if new.org_id is distinct from old.org_id
        or new.name_key is distinct from old.name_key then
        raise exception 'Category preference identity cannot be changed.'
            using errcode = '42501';
    end if;
    return new;
end;
$function$;

-- PostgreSQL runs same-kind triggers in alphabetical order. This follows
-- bastet_normalize_name and precedes bastet_timestamps.
create trigger bastet_protect_preference_identity
before update on public.item_category_preferences
for each row execute function public.protect_category_preference_identity();

revoke all on function public.protect_category_preference_identity()
    from public, anon, authenticated, service_role;

commit;
