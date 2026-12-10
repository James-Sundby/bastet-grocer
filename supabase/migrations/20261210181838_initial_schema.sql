SET local check_function_bodies = off;

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON SEQUENCES FROM "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON SEQUENCES FROM "authenticated";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON SEQUENCES FROM "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON FUNCTIONS FROM "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON FUNCTIONS FROM "authenticated";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON FUNCTIONS FROM "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON TABLES FROM "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON TABLES FROM "authenticated";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON TABLES FROM "service_role";

CREATE TABLE "public"."item_categories" (
  "value" text NOT NULL,
  "label" text NOT NULL,
  CONSTRAINT "item_categories_pkey" PRIMARY KEY (VALUE)
);

ALTER TABLE "public"."item_categories"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."item_categories" FROM "anon";

CREATE TABLE "public"."item_category_preferences" (
  "org_id"     text                     NOT NULL,
  "name_key"   text                     NOT NULL,
  "category"   text                     NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "item_category_preferences_name_key_length" CHECK (((char_length(name_key) >= 1) AND (char_length(name_key) <= 50))),
  CONSTRAINT "item_category_preferences_pkey" PRIMARY KEY (org_id, name_key)
);

ALTER TABLE "public"."item_category_preferences"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."item_category_preferences" FROM "anon";

CREATE TABLE "public"."items" (
  "id"         uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "list_id"    uuid                     NOT NULL,
  "org_id"     text                     NOT NULL,
  "name"       text                     NOT NULL,
  "name_key"   text                     NOT NULL,
  "quantity"   integer                  NOT NULL,
  "category"   text                     NOT NULL,
  "note"       text                     NOT NULL DEFAULT ''::text,
  "completed"  boolean                  NOT NULL DEFAULT false,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "items_list_id_name_key_key" UNIQUE (list_id, name_key),
  CONSTRAINT "items_name_check" CHECK (((char_length(name) >= 1) AND (char_length(name) <= 50))),
  CONSTRAINT "items_note_check" CHECK ((char_length(note) <= 120)),
  CONSTRAINT "items_pkey" PRIMARY KEY (id),
  CONSTRAINT "items_quantity_check" CHECK (((quantity >= 1) AND (quantity <= 99)))
);

ALTER TABLE "public"."items"
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."items"
  REPLICA IDENTITY FULL;

REVOKE ALL ON TABLE "public"."items" FROM "anon";

CREATE TABLE "public"."lists" (
  "id"         uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "org_id"     text                     NOT NULL,
  "title"      text                     NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "lists_id_org_id_key" UNIQUE (id, org_id),
  CONSTRAINT "lists_pkey" PRIMARY KEY (id),
  "created_by" text                     NOT NULL DEFAULT (auth.jwt() ->> 'sub'::text)
);

ALTER TABLE "public"."lists"
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."lists"
  REPLICA IDENTITY FULL;

REVOKE ALL ON TABLE "public"."lists" FROM "anon";

CREATE TABLE "public"."quick_add_items" (
  "id"         uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "name"       text                     NOT NULL,
  "name_key"   text                     NOT NULL,
  "quantity"   integer                  NOT NULL,
  "category"   text                     NOT NULL,
  "note"       text                     NOT NULL DEFAULT ''::text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "quick_add_items_name_check" CHECK (((char_length(name) >= 1) AND (char_length(name) <= 50))),
  CONSTRAINT "quick_add_items_note_check" CHECK ((char_length(note) <= 120)),
  CONSTRAINT "quick_add_items_pkey" PRIMARY KEY (id),
  CONSTRAINT "quick_add_items_quantity_check" CHECK (((quantity >= 1) AND (quantity <= 99))),
  "user_id"    text                     NOT NULL DEFAULT (auth.jwt() ->> 'sub'::text),
  CONSTRAINT "quick_add_items_user_id_name_key_key" UNIQUE (user_id, name_key)
);

ALTER TABLE "public"."quick_add_items"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."quick_add_items" FROM "anon";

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
    v_quantity integer := least(greatest(coalesce(p_quantity, 1), 1), 99);
    v_category text := coalesce(nullif(lower(btrim(coalesce(p_category, ''))), ''), 'other');
    v_note text := btrim(coalesce(p_note, ''));
begin
    if v_org_id is null or public.current_user_id() is null
        or public.can_edit_current_org() is not true then
        raise exception 'You do not have permission to edit this household.' using errcode = '42501';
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
        v_org_id, p_list_id, v_name, v_name_key, v_quantity,
        v_category, v_note, coalesce(p_completed, false)
    )
    on conflict on constraint items_list_id_name_key_key
    do update set
        quantity = least(i.quantity + excluded.quantity, 99),
        note = case when excluded.note <> '' then excluded.note else i.note end
    returning i.id, i.name, i.quantity, i.category, i.note, i.completed, i.updated_at;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."add_or_increment_item"(uuid, text, integer, text, text, boolean) FROM PUBLIC, "anon", "service_role";

CREATE OR REPLACE FUNCTION public.add_or_increment_quick_add_item (
  p_name     text,
  p_quantity integer DEFAULT 1,
  p_category text    DEFAULT 'other'::text,
  p_note     text    DEFAULT ''::text
)
  RETURNS TABLE (
    id       uuid,
    name     text,
    quantity integer,
    category text,
    note     text,
    action   text
  )
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
    v_user_id text := public.current_user_id();
    v_name text := btrim(coalesce(p_name, ''));
    v_key text := public.normalize_item_name_key(p_name);
    v_category text := lower(btrim(coalesce(p_category, '')));
    v_note text := btrim(coalesce(p_note, ''));
    v_item public.quick_add_items%rowtype;
begin
    if v_user_id is null then
        raise exception 'User is required.' using errcode = '42501';
    end if;
    if v_key = '' or char_length(v_name) > 50 then
        raise exception 'Item name must be between 1 and 50 characters.';
    end if;
    if p_quantity is null or p_quantity not between 1 and 99 then
        raise exception 'Quantity must stay between 1 and 99.';
    end if;
    if char_length(v_note) > 120 then
        raise exception 'Note must be 120 characters or less.';
    end if;
    if not exists (
        select 1 from public.item_categories c where c.value = v_category
    ) then
        raise exception 'Invalid category.';
    end if;

    loop
        insert into public.quick_add_items as q (user_id, name, name_key, quantity, category, note)
        values (v_user_id, v_name, v_key, p_quantity, v_category, v_note)
        on conflict on constraint quick_add_items_user_id_name_key_key do nothing
        returning q.* into v_item;

        if found then
            return query select v_item.id, v_item.name, v_item.quantity,
                v_item.category, v_item.note, 'created'::text;
            return;
        end if;

        select q.* into v_item
        from public.quick_add_items q
        where q.user_id = v_user_id and q.name_key = v_key
        for no key update;

        if not found then
            continue;
        end if;

        if v_item.quantity + p_quantity > 99 then
            raise exception 'Quantity must stay between 1 and 99.';
        end if;

        update public.quick_add_items as q
        set quantity = q.quantity + p_quantity,
            note = case when v_note <> '' then v_note else q.note end
        where q.id = v_item.id and q.user_id = v_user_id
        returning q.* into v_item;

        if found then
            return query select v_item.id, v_item.name, v_item.quantity,
                v_item.category, v_item.note, 'updated'::text;
            return;
        end if;
    end loop;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."add_or_increment_quick_add_item"(text, integer, text, text) FROM PUBLIC, "anon", "service_role";

CREATE OR REPLACE FUNCTION public.add_quick_add_to_list (
  p_quick_add_id uuid,
  p_list_id      uuid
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
  SET search_path TO 'public'
  AS $function$
declare
  v_user_id text := public.current_user_id();
  v_quick_add record;
begin
  if v_user_id is null then
    raise exception 'User is required.';
  end if;

  select
    q.name,
    q.quantity,
    q.category,
    q.note
  into v_quick_add
  from public.quick_add_items q
  where q.id = p_quick_add_id
    and q.user_id = v_user_id;

  if not found then
    raise exception 'Quick add item not found.';
  end if;

  return query
  select
    added.id,
    added.name,
    added.quantity,
    added.category,
    added.note,
    added.completed,
    added.updated_at
  from public.add_or_increment_item(
    p_list_id,
    v_quick_add.name,
    v_quick_add.quantity,
    v_quick_add.category,
    coalesce(v_quick_add.note, ''),
    false
  ) as added;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."add_quick_add_to_list"(uuid, uuid) FROM PUBLIC, "anon", "service_role";

CREATE OR REPLACE FUNCTION public.can_edit_current_org()
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select public.current_org_role() in (
    'org:admin',
    'org:member',
    'admin',
    'member'
  )
$function$;

REVOKE ALL ON FUNCTION "public"."can_edit_current_org"() FROM PUBLIC, "anon", "service_role";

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
begin
    if p_delta is null or p_delta not in (-1, 1) then
        raise exception 'Quantity change must be -1 or 1.';
    end if;
    if v_org_id is null or public.current_user_id() is null
        or public.can_edit_current_org() is not true then
        raise exception 'You do not have permission to edit this household.' using errcode = '42501';
    end if;

    return query
    update public.items i
    set quantity = i.quantity + p_delta
    where i.id = p_item_id and i.org_id = v_org_id
        and i.quantity + p_delta between 1 and 99
    returning i.id, i.quantity, i.updated_at;

    if not found then
        raise exception 'Item not found or quantity must stay between 1 and 99.';
    end if;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."change_item_quantity"(uuid, integer) FROM PUBLIC, "anon", "service_role";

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
begin
    if v_user_id is null then
        raise exception 'User is required.' using errcode = '42501';
    end if;
    if p_delta is null or p_delta not in (-1, 1) then
        raise exception 'Quantity change must be -1 or 1.';
    end if;
    return query
    update public.quick_add_items q
    set quantity = q.quantity + p_delta
    where q.id = p_item_id and q.user_id = v_user_id
        and q.quantity + p_delta between 1 and 99
    returning q.id, q.quantity;
    if not found then
        raise exception 'Quick add not found or quantity must stay between 1 and 99.';
    end if;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."change_quick_add_quantity"(uuid, integer) FROM PUBLIC, "anon", "service_role";

CREATE OR REPLACE FUNCTION public.clear_completed_items (
  p_list_id uuid
)
  RETURNS integer
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
    v_org_id text := public.current_org_id();
    v_deleted_count integer;
begin
    if v_org_id is null or public.current_user_id() is null
        or public.is_current_org_admin() is not true then
        raise exception 'Only household administrators can clear completed items.' using errcode = '42501';
    end if;
    if not exists (
        select 1 from public.lists l where l.id = p_list_id and l.org_id = v_org_id
    ) then
        raise exception 'List not found.';
    end if;
    delete from public.items i
    where i.org_id = v_org_id and i.list_id = p_list_id and i.completed;
    get diagnostics v_deleted_count = row_count;
    return v_deleted_count;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."clear_completed_items"(uuid) FROM PUBLIC, "anon", "service_role";

CREATE OR REPLACE FUNCTION public.current_org_id()
  RETURNS text
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select coalesce(
    auth.jwt()->>'org_id',
    auth.jwt()->'o'->>'id'
  )
$function$;

REVOKE ALL ON FUNCTION "public"."current_org_id"() FROM PUBLIC, "anon", "service_role";

CREATE OR REPLACE FUNCTION public.current_org_role()
  RETURNS text
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select coalesce(
    auth.jwt()->>'org_role',
    auth.jwt()->'o'->>'rol'
  )
$function$;

REVOKE ALL ON FUNCTION "public"."current_org_role"() FROM PUBLIC, "anon", "service_role";

CREATE OR REPLACE FUNCTION public.current_user_id()
  RETURNS text
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select auth.jwt()->>'sub'
$function$;

REVOKE ALL ON FUNCTION "public"."current_user_id"() FROM PUBLIC, "anon", "service_role";

CREATE OR REPLACE FUNCTION public.delete_grocery_list (
  p_list_id uuid
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
    v_org_id text := public.current_org_id();
    v_user_id text := public.current_user_id();
    v_list_count bigint;
    v_deleted_id uuid;
begin
    if v_org_id is null or v_user_id is null
        or public.is_current_org_admin() is not true then
        raise exception 'Only household administrators can delete shopping lists.'
            using errcode = '42501';
    end if;

    if p_list_id is null then
        raise exception 'List ID is required.';
    end if;

    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('bastet:lists:' || v_org_id, 0)
    );

    select count(*) into v_list_count
    from (
        select l.id from public.lists l
        where l.org_id = v_org_id
        order by l.id
        for no key update
    ) as locked_lists;

    if not exists (
        select 1 from public.lists l
        where l.id = p_list_id and l.org_id = v_org_id
    ) then
        raise exception 'Shopping list not found.';
    end if;

    if v_list_count <= 1 then
        raise exception 'Every household needs at least one shopping list.';
    end if;

    delete from public.lists l
    where l.id = p_list_id and l.org_id = v_org_id
    returning l.id into v_deleted_id;

    if v_deleted_id is null then
        raise exception 'Shopping list could not be deleted.';
    end if;

    return v_deleted_id;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."delete_grocery_list"(uuid) FROM PUBLIC, "anon", "service_role";

CREATE OR REPLACE FUNCTION public.ensure_default_list()
  RETURNS TABLE (
    id         uuid,
    title      text,
    created_at timestamp with time zone,
    updated_at timestamp with time zone
  )
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
    v_org_id text := public.current_org_id();
    v_user_id text := public.current_user_id();
begin
    if v_org_id is null or v_user_id is null
        or public.can_edit_current_org() is not true then
        raise exception 'An authenticated household member is required.'
            using errcode = '42501';
    end if;

    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('bastet:lists:' || v_org_id, 0)
    );

    return query
    select l.id, l.title, l.created_at, l.updated_at
    from public.lists l
    where l.org_id = v_org_id
    order by l.created_at, l.id
    limit 1;

    if found then return; end if;

    return query
    insert into public.lists as l (org_id, title, created_by)
    values (v_org_id, 'Shopping List', v_user_id)
    returning l.id, l.title, l.created_at, l.updated_at;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."ensure_default_list"() FROM PUBLIC, "anon", "service_role";

CREATE OR REPLACE FUNCTION public.is_current_org_admin()
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select public.current_org_role() in (
    'org:admin',
    'admin'
  )
$function$;

REVOKE ALL ON FUNCTION "public"."is_current_org_admin"() FROM PUBLIC, "anon", "service_role";

CREATE OR REPLACE FUNCTION public.lock_household_list_insert()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
begin
    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('bastet:lists:' || new.org_id, 0)
    );
    return new;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."lock_household_list_insert"() FROM PUBLIC, "anon", "authenticated", "service_role";

CREATE OR REPLACE FUNCTION public.normalize_category_preference_row()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
begin
    new.name_key := public.normalize_item_name_key(new.name_key);
    return new;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."normalize_category_preference_row"() FROM PUBLIC, "anon", "authenticated", "service_role";

CREATE OR REPLACE FUNCTION public.normalize_grocery_item_row()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
begin
    new.name_key := public.normalize_item_name_key(new.name);
    return new;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."normalize_grocery_item_row"() FROM PUBLIC, "anon", "authenticated", "service_role";

CREATE OR REPLACE FUNCTION public.normalize_item_name_key (
  p_name text
)
  RETURNS text
  LANGUAGE sql
  IMMUTABLE
  SET search_path TO ''
  AS $function$
    select lower(btrim(regexp_replace(coalesce(p_name, ''), U&'[\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF]+', ' ', 'g')));
$function$;

REVOKE ALL ON FUNCTION "public"."normalize_item_name_key"(text) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.set_grocery_row_timestamps()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
begin
    if tg_op = 'INSERT' then
        new.created_at := clock_timestamp();
        new.updated_at := new.created_at;
    else
        new.created_at := old.created_at;
        new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
    end if;
    return new;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."set_grocery_row_timestamps"() FROM PUBLIC, "anon", "authenticated", "service_role";

ALTER TABLE "public"."item_category_preferences"
  ADD CONSTRAINT "item_category_preferences_category_fkey" FOREIGN KEY (category) REFERENCES public.item_categories(VALUE) ON UPDATE RESTRICT ON DELETE RESTRICT;

ALTER TABLE "public"."items"
  ADD CONSTRAINT "items_category_fkey" FOREIGN KEY (category) REFERENCES public.item_categories(VALUE) ON UPDATE RESTRICT ON DELETE RESTRICT;

ALTER TABLE "public"."items"
  ADD CONSTRAINT "items_list_id_org_id_fkey" FOREIGN KEY (list_id, org_id) REFERENCES public.lists(id, org_id) ON DELETE CASCADE;

ALTER TABLE "public"."quick_add_items"
  ADD CONSTRAINT "quick_add_items_category_fkey" FOREIGN KEY (category) REFERENCES public.item_categories(VALUE) ON UPDATE RESTRICT ON DELETE RESTRICT;

CREATE INDEX items_list_id_category_name_idx ON public.items USING btree (list_id, category, name);

CREATE INDEX items_list_id_idx ON public.items USING btree (list_id);

CREATE INDEX items_org_id_idx ON public.items USING btree (org_id);

CREATE INDEX lists_org_id_idx ON public.lists USING btree (org_id);

CREATE TRIGGER bastet_normalize_name
  BEFORE INSERT OR UPDATE ON public.item_category_preferences
  FOR EACH ROW
  EXECUTE FUNCTION public.normalize_category_preference_row();

CREATE TRIGGER bastet_timestamps
  BEFORE INSERT OR UPDATE ON public.item_category_preferences
  FOR EACH ROW
  EXECUTE FUNCTION public.set_grocery_row_timestamps();

CREATE TRIGGER bastet_normalize_name
  BEFORE INSERT OR UPDATE ON public.items
  FOR EACH ROW
  EXECUTE FUNCTION public.normalize_grocery_item_row();

CREATE TRIGGER bastet_timestamps
  BEFORE INSERT OR UPDATE ON public.items
  FOR EACH ROW
  EXECUTE FUNCTION public.set_grocery_row_timestamps();

CREATE TRIGGER bastet_lock_list_insert
  BEFORE INSERT ON public.lists
  FOR EACH ROW
  EXECUTE FUNCTION public.lock_household_list_insert();

CREATE TRIGGER bastet_timestamps
  BEFORE INSERT OR UPDATE ON public.lists
  FOR EACH ROW
  EXECUTE FUNCTION public.set_grocery_row_timestamps();

CREATE TRIGGER bastet_normalize_name
  BEFORE INSERT OR UPDATE ON public.quick_add_items
  FOR EACH ROW
  EXECUTE FUNCTION public.normalize_grocery_item_row();

CREATE TRIGGER bastet_timestamps
  BEFORE INSERT OR UPDATE ON public.quick_add_items
  FOR EACH ROW
  EXECUTE FUNCTION public.set_grocery_row_timestamps();

CREATE POLICY "item_categories_read" ON "public"."item_categories"
  FOR SELECT
  TO "authenticated"
  USING (true);

CREATE POLICY "Household admins can create category preferences" ON "public"."item_category_preferences"
  FOR INSERT
  TO "authenticated"
  WITH CHECK (((org_id = ( SELECT public.current_org_id() AS current_org_id)) AND ( SELECT public.is_current_org_admin() AS is_current_org_admin)));

CREATE POLICY "Household admins can delete category preferences" ON "public"."item_category_preferences"
  FOR DELETE
  TO "authenticated"
  USING (((org_id = ( SELECT public.current_org_id() AS current_org_id)) AND ( SELECT public.is_current_org_admin() AS is_current_org_admin)));

CREATE POLICY "Household admins can update category preferences" ON "public"."item_category_preferences"
  FOR UPDATE
  TO "authenticated"
  USING (((org_id = ( SELECT public.current_org_id() AS current_org_id)) AND ( SELECT public.is_current_org_admin() AS is_current_org_admin)))
  WITH CHECK (((org_id = ( SELECT public.current_org_id() AS current_org_id)) AND ( SELECT public.is_current_org_admin() AS is_current_org_admin)));

CREATE POLICY "Household members can read category preferences" ON "public"."item_category_preferences"
  FOR SELECT
  TO "authenticated"
  USING ((org_id = ( SELECT public.current_org_id() AS current_org_id)));

CREATE POLICY "org admins can delete items" ON "public"."items"
  FOR DELETE
  TO "authenticated"
  USING (((org_id = ( SELECT public.current_org_id() AS current_org_id)) AND ( SELECT public.is_current_org_admin() AS is_current_org_admin)));

CREATE POLICY "org members can create items" ON "public"."items"
  FOR INSERT
  TO "authenticated"
  WITH CHECK (((org_id = public.current_org_id()) AND public.can_edit_current_org()));

CREATE POLICY "org members can read items" ON "public"."items"
  FOR SELECT
  TO "authenticated"
  USING ((org_id = public.current_org_id()));

CREATE POLICY "org members can update items" ON "public"."items"
  FOR UPDATE
  TO "authenticated"
  USING (((org_id = public.current_org_id()) AND public.can_edit_current_org()))
  WITH CHECK (((org_id = public.current_org_id()) AND public.can_edit_current_org()));

CREATE POLICY "org admins can create lists" ON "public"."lists"
  FOR INSERT
  TO "authenticated"
  WITH CHECK (((org_id = ( SELECT public.current_org_id() AS current_org_id)) AND ( SELECT public.is_current_org_admin() AS is_current_org_admin)));

CREATE POLICY "org admins can update lists" ON "public"."lists"
  FOR UPDATE
  TO "authenticated"
  USING (((org_id = ( SELECT public.current_org_id() AS current_org_id)) AND ( SELECT public.is_current_org_admin() AS is_current_org_admin)))
  WITH CHECK (((org_id = ( SELECT public.current_org_id() AS current_org_id)) AND ( SELECT public.is_current_org_admin() AS is_current_org_admin)));

CREATE POLICY "org members can read lists" ON "public"."lists"
  FOR SELECT
  TO "authenticated"
  USING ((org_id = public.current_org_id()));

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."items";

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."lists";

GRANT EXECUTE ON FUNCTION "public"."add_or_increment_item"(uuid, text, integer, text, text, boolean) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."add_or_increment_item"(uuid, text, integer, text, text, boolean) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."add_or_increment_item"(uuid, text, integer, text, text, boolean) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."add_or_increment_quick_add_item"(text, integer, text, text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."add_or_increment_quick_add_item"(text, integer, text, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."add_or_increment_quick_add_item"(text, integer, text, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."add_quick_add_to_list"(uuid, uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."add_quick_add_to_list"(uuid, uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."add_quick_add_to_list"(uuid, uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."can_edit_current_org"() TO "authenticated";

REVOKE ALL ON FUNCTION "public"."can_edit_current_org"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."can_edit_current_org"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."change_item_quantity"(uuid, integer) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."change_item_quantity"(uuid, integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."change_item_quantity"(uuid, integer) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."change_quick_add_quantity"(uuid, integer) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."change_quick_add_quantity"(uuid, integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."change_quick_add_quantity"(uuid, integer) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."clear_completed_items"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."clear_completed_items"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."clear_completed_items"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."current_org_id"() TO "authenticated";

REVOKE ALL ON FUNCTION "public"."current_org_id"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."current_org_id"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."current_org_role"() TO "authenticated";

REVOKE ALL ON FUNCTION "public"."current_org_role"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."current_org_role"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."current_user_id"() TO "authenticated";

REVOKE ALL ON FUNCTION "public"."current_user_id"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."current_user_id"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."delete_grocery_list"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."delete_grocery_list"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."delete_grocery_list"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."ensure_default_list"() TO "authenticated";

REVOKE ALL ON FUNCTION "public"."ensure_default_list"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."ensure_default_list"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."is_current_org_admin"() TO "authenticated";

REVOKE ALL ON FUNCTION "public"."is_current_org_admin"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."is_current_org_admin"() TO "postgres";

REVOKE ALL ON FUNCTION "public"."lock_household_list_insert"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."lock_household_list_insert"() TO "postgres";

REVOKE ALL ON FUNCTION "public"."normalize_category_preference_row"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."normalize_category_preference_row"() TO "postgres";

REVOKE ALL ON FUNCTION "public"."normalize_grocery_item_row"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."normalize_grocery_item_row"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."normalize_item_name_key"(text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."normalize_item_name_key"(text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."normalize_item_name_key"(text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."normalize_item_name_key"(text) TO "service_role";

REVOKE ALL ON FUNCTION "public"."set_grocery_row_timestamps"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."set_grocery_row_timestamps"() TO "postgres";

REVOKE ALL ON TABLE "public"."item_categories" FROM "authenticated";

GRANT SELECT ON TABLE "public"."item_categories" TO "authenticated";

REVOKE ALL ON TABLE "public"."item_categories" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."item_categories" TO "postgres";

REVOKE ALL ON TABLE "public"."item_categories" FROM "service_role";

GRANT SELECT ON TABLE "public"."item_categories" TO "service_role";

REVOKE ALL ON TABLE "public"."item_category_preferences" FROM "authenticated";

GRANT DELETE, INSERT, MAINTAIN, SELECT, UPDATE ON TABLE "public"."item_category_preferences" TO "authenticated";

REVOKE ALL ON TABLE "public"."item_category_preferences" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."item_category_preferences" TO "postgres";

REVOKE ALL ON TABLE "public"."item_category_preferences" FROM "service_role";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."item_category_preferences" TO "service_role";

REVOKE ALL ON TABLE "public"."items" FROM "authenticated";

REVOKE ALL ("category") ON TABLE "public"."items" FROM "authenticated";

GRANT UPDATE ("category") ON TABLE "public"."items" TO "authenticated";

REVOKE ALL ("completed") ON TABLE "public"."items" FROM "authenticated";

GRANT UPDATE ("completed") ON TABLE "public"."items" TO "authenticated";

REVOKE ALL ("name_key") ON TABLE "public"."items" FROM "authenticated";

GRANT UPDATE ("name_key") ON TABLE "public"."items" TO "authenticated";

REVOKE ALL ("name") ON TABLE "public"."items" FROM "authenticated";

GRANT UPDATE ("name") ON TABLE "public"."items" TO "authenticated";

REVOKE ALL ("note") ON TABLE "public"."items" FROM "authenticated";

GRANT UPDATE ("note") ON TABLE "public"."items" TO "authenticated";

REVOKE ALL ("quantity") ON TABLE "public"."items" FROM "authenticated";

GRANT UPDATE ("quantity") ON TABLE "public"."items" TO "authenticated";

REVOKE ALL ("updated_at") ON TABLE "public"."items" FROM "authenticated";

GRANT UPDATE ("updated_at") ON TABLE "public"."items" TO "authenticated";

GRANT DELETE, INSERT, SELECT ON TABLE "public"."items" TO "authenticated";

REVOKE ALL ON TABLE "public"."items" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."items" TO "postgres";

REVOKE ALL ON TABLE "public"."items" FROM "service_role";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."items" TO "service_role";

REVOKE ALL ON TABLE "public"."lists" FROM "authenticated";

GRANT INSERT, SELECT, UPDATE ON TABLE "public"."lists" TO "authenticated";

REVOKE ALL ON TABLE "public"."lists" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."lists" TO "postgres";

REVOKE ALL ON TABLE "public"."lists" FROM "service_role";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."lists" TO "service_role";

REVOKE ALL ON TABLE "public"."quick_add_items" FROM "authenticated";

GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE "public"."quick_add_items" TO "authenticated";

REVOKE ALL ON TABLE "public"."quick_add_items" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."quick_add_items" TO "postgres";

REVOKE ALL ON TABLE "public"."quick_add_items" FROM "service_role";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."quick_add_items" TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLES TO "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLES TO "authenticated";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLES TO "service_role";

CREATE INDEX quick_add_items_user_id_category_name_idx ON public.quick_add_items USING btree (user_id, category, name);

CREATE INDEX quick_add_items_user_id_idx ON public.quick_add_items USING btree (user_id);

CREATE POLICY "users can create own quick adds" ON "public"."quick_add_items"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((user_id = public.current_user_id()));

CREATE POLICY "users can delete own quick adds" ON "public"."quick_add_items"
  FOR DELETE
  TO "authenticated"
  USING ((user_id = public.current_user_id()));

CREATE POLICY "users can read own quick adds" ON "public"."quick_add_items"
  FOR SELECT
  TO "authenticated"
  USING ((user_id = public.current_user_id()));

CREATE POLICY "users can update own quick adds" ON "public"."quick_add_items"
  FOR UPDATE
  TO "authenticated"
  USING ((user_id = public.current_user_id()))
  WITH CHECK ((user_id = public.current_user_id()));

ALTER TABLE "public"."item_category_preferences"
  ADD CONSTRAINT "preferences_name_key_normalized" CHECK (((name_key <> ''::text) AND (name_key = public.normalize_item_name_key(name_key))));

ALTER TABLE "public"."items"
  ADD CONSTRAINT "items_name_key_normalized" CHECK (((name_key <> ''::text) AND (name_key = public.normalize_item_name_key(name))));

ALTER TABLE "public"."lists"
  ADD CONSTRAINT "lists_title_check" CHECK ((((char_length(title) >= 1) AND (char_length(title) <= 50)) AND (public.normalize_item_name_key(title) <> ''::text)));

ALTER TABLE "public"."quick_add_items"
  ADD CONSTRAINT "quick_add_items_name_key_normalized" CHECK (((name_key <> ''::text) AND (name_key = public.normalize_item_name_key(name))));
