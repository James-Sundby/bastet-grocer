-- Preserve existing RPC signatures, invoker security, search paths and grants.
-- Existing migrations remain unchanged.
begin;

CREATE OR REPLACE FUNCTION public.add_or_increment_item (
  p_list_id   uuid,
  p_name      text,
  p_quantity  integer DEFAULT 1,
  p_category  text    DEFAULT 'other'::text,
  p_note      text    DEFAULT ''::text,
  p_completed boolean DEFAULT false
)
  RETURNS TABLE (
    id         uuid,
    name       text,
    quantity   integer,
    category   text,
    note       text,
    completed  boolean,
    updated_at timestamp with time zone
  )
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
    v_org_id text := public.current_org_id();
    v_name text := btrim(coalesce(p_name, ''));
    v_name_key text := public.normalize_item_name_key(p_name);
    v_category text := coalesce(nullif(lower(btrim(coalesce(p_category, ''))), ''), 'other');
    v_note text := btrim(coalesce(p_note, ''));
begin
    if v_org_id is null or public.current_user_id() is null
        or public.can_edit_current_org() is not true then
        raise exception 'You do not have permission to edit this household.' using errcode = '42501';
    end if;

    if p_quantity is null or p_quantity not between 1 and 99 then
        raise exception 'Quantity must stay between 1 and 99.';
    end if;

    if v_name_key = '' or char_length(v_name) > 50 then
        raise exception 'Item name must be between 1 and 50 characters.';
    end if;
    if char_length(v_note) > 120 then
        raise exception 'Note must be 120 characters or less.';
    end if;
    if not exists (
        select 1 from public.item_categories c where c.value = v_category
    ) then
        raise exception 'Invalid category.';
    end if;
    if not exists (
        select 1 from public.lists l where l.id = p_list_id and l.org_id = v_org_id
    ) then
        raise exception 'List not found.';
    end if;

    return query
    insert into public.items as i (
        org_id, list_id, name, name_key, quantity, category, note, completed
    ) values (
        v_org_id, p_list_id, v_name, v_name_key, p_quantity,
        v_category, v_note, coalesce(p_completed, false)
    )
    on conflict on constraint items_list_id_name_key_key
    do update set
        quantity = i.quantity + excluded.quantity,
        completed = false,
        note = case when excluded.note <> '' then excluded.note else i.note end
    where i.quantity + excluded.quantity <= 99
    returning i.id, i.name, i.quantity, i.category, i.note, i.completed, i.updated_at;

    if not found then
        raise exception 'Shopping item combined quantity exceeds 99.';
    end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.change_item_quantity (
  p_item_id uuid,
  p_delta   integer
)
  RETURNS TABLE (
    id         uuid,
    quantity   integer,
    updated_at timestamp with time zone
  )
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
    v_org_id text := public.current_org_id();
    v_quantity integer;
begin
    if p_delta is null or p_delta not in (-1, 1) then
        raise exception 'Quantity change must be -1 or 1.';
    end if;
    if v_org_id is null or public.current_user_id() is null
        or public.can_edit_current_org() is not true then
        raise exception 'You do not have permission to edit this household.' using errcode = '42501';
    end if;

    -- Lock the authorized row before checking its quantity, so the check
    -- and update cannot race with another quantity mutation.
    select i.quantity into v_quantity
    from public.items i
    where i.id = p_item_id and i.org_id = v_org_id
    for no key update;

    if not found then
        raise exception 'Item not found.';
    end if;
    if v_quantity + p_delta < 1 then
        raise exception 'Quantity cannot be below 1.';
    end if;
    if v_quantity + p_delta > 99 then
        raise exception 'Quantity cannot exceed 99.';
    end if;

    return query
    update public.items i
    set quantity = i.quantity + p_delta
    where i.id = p_item_id and i.org_id = v_org_id
    returning i.id, i.quantity, i.updated_at;

    if not found then
        raise exception 'Item not found.';
    end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.change_quick_add_quantity (
  p_item_id uuid,
  p_delta   integer
)
  RETURNS TABLE (
    id       uuid,
    quantity integer
  )
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
    v_user_id text := public.current_user_id();
    v_quantity integer;
begin
    if v_user_id is null then
        raise exception 'User is required.' using errcode = '42501';
    end if;
    if p_delta is null or p_delta not in (-1, 1) then
        raise exception 'Quantity change must be -1 or 1.';
    end if;
    -- Lock the authorized row before checking its quantity, so the check
    -- and update cannot race with another quantity mutation.
    select q.quantity into v_quantity
    from public.quick_add_items q
    where q.id = p_item_id and q.user_id = v_user_id
    for no key update;

    if not found then
        raise exception 'Quick add item not found.';
    end if;
    if v_quantity + p_delta < 1 then
        raise exception 'Quantity cannot be below 1.';
    end if;
    if v_quantity + p_delta > 99 then
        raise exception 'Quantity cannot exceed 99.';
    end if;

    return query
    update public.quick_add_items q
    set quantity = q.quantity + p_delta
    where q.id = p_item_id and q.user_id = v_user_id
    returning q.id, q.quantity;
    if not found then
        raise exception 'Quick add item not found.';
    end if;
end;
$function$;

commit;
