-- Local disposable database only. Fixtures and test changes are rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions, pg_catalog;
select plan(48);


-- Schema and access grants (catalog checks as the test runner)
select ok((select relrowsecurity from pg_class where oid = 'public.lists'::regclass), 'lists: RLS enabled');
select ok(not has_table_privilege('anon', 'public.lists', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'), 'lists: anon has no table privileges');
select ok(not has_table_privilege('authenticated', 'public.lists', 'TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'), 'lists: authenticated has no administrative table privileges');
select ok(not has_table_privilege('service_role', 'public.lists', 'TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'), 'lists: service_role has no administrative table privileges');
select ok((select relrowsecurity from pg_class where oid = 'public.items'::regclass), 'items: RLS enabled');
select ok(not has_table_privilege('anon', 'public.items', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'), 'items: anon has no table privileges');
select ok(not has_table_privilege('authenticated', 'public.items', 'TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'), 'items: authenticated has no administrative table privileges');
select ok(not has_table_privilege('service_role', 'public.items', 'TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'), 'items: service_role has no administrative table privileges');
select ok((select relrowsecurity from pg_class where oid = 'public.quick_add_items'::regclass), 'quick_add_items: RLS enabled');
select ok(not has_table_privilege('anon', 'public.quick_add_items', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'), 'quick_add_items: anon has no table privileges');
select ok(not has_table_privilege('authenticated', 'public.quick_add_items', 'TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'), 'quick_add_items: authenticated has no administrative table privileges');
select ok(not has_table_privilege('service_role', 'public.quick_add_items', 'TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'), 'quick_add_items: service_role has no administrative table privileges');
select ok((select relrowsecurity from pg_class where oid = 'public.item_category_preferences'::regclass), 'item_category_preferences: RLS enabled');
select ok(not has_table_privilege('anon', 'public.item_category_preferences', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'), 'item_category_preferences: anon has no table privileges');
select ok(not has_table_privilege('authenticated', 'public.item_category_preferences', 'TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'), 'item_category_preferences: authenticated has no administrative table privileges');
select ok(not has_table_privilege('service_role', 'public.item_category_preferences', 'TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'), 'item_category_preferences: service_role has no administrative table privileges');
select ok((select relrowsecurity from pg_class where oid = 'public.item_categories'::regclass), 'item_categories: RLS enabled');
select ok(not has_table_privilege('anon', 'public.item_categories', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'), 'item_categories: anon has no table privileges');
select ok(not has_table_privilege('authenticated', 'public.item_categories', 'TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'), 'item_categories: authenticated has no administrative table privileges');
select ok(not has_table_privilege('service_role', 'public.item_categories', 'TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'), 'item_categories: service_role has no administrative table privileges');
select ok(not has_column_privilege('authenticated','public.items','id','UPDATE'), 'items.id: protected from direct update');
select ok(not has_column_privilege('authenticated','public.items','org_id','UPDATE'), 'items.org_id: protected from direct update');
select ok(not has_column_privilege('authenticated','public.items','list_id','UPDATE'), 'items.list_id: protected from direct update');
select ok(not has_column_privilege('authenticated','public.items','created_at','UPDATE'), 'items.created_at: protected from direct update');
select ok(has_column_privilege('authenticated','public.items','name','UPDATE'), 'items.name: editable column grant');
select ok(has_column_privilege('authenticated','public.items','quantity','UPDATE'), 'items.quantity: editable column grant');
select ok(has_column_privilege('authenticated','public.items','completed','UPDATE'), 'items.completed: editable column grant');
select ok(has_column_privilege('authenticated','public.items','category','UPDATE'), 'items.category: editable column grant');
select ok(has_column_privilege('authenticated','public.items','note','UPDATE'), 'items.note: editable column grant');
select ok(not has_table_privilege('authenticated','public.lists','DELETE'), 'lists: no direct DELETE grant');
select ok(not has_table_privilege('authenticated','public.item_categories','INSERT,UPDATE,DELETE'), 'categories: authenticated cannot mutate reference data');
select ok(has_function_privilege('authenticated','public.add_or_increment_item(uuid,text,integer,text,text,boolean)','EXECUTE') and not has_function_privilege('anon','public.add_or_increment_item(uuid,text,integer,text,text,boolean)','EXECUTE') and not has_function_privilege('service_role','public.add_or_increment_item(uuid,text,integer,text,text,boolean)','EXECUTE'), 'add_or_increment_item(uuid,text,integer,text,text,boolean): authenticated grant; anon and service_role denied');
select ok(has_function_privilege('authenticated','public.add_or_increment_quick_add_item(text,integer,text,text)','EXECUTE') and not has_function_privilege('anon','public.add_or_increment_quick_add_item(text,integer,text,text)','EXECUTE') and not has_function_privilege('service_role','public.add_or_increment_quick_add_item(text,integer,text,text)','EXECUTE'), 'add_or_increment_quick_add_item(text,integer,text,text): authenticated grant; anon and service_role denied');
select ok(has_function_privilege('authenticated','public.add_quick_add_to_list(uuid,uuid)','EXECUTE') and not has_function_privilege('anon','public.add_quick_add_to_list(uuid,uuid)','EXECUTE') and not has_function_privilege('service_role','public.add_quick_add_to_list(uuid,uuid)','EXECUTE'), 'add_quick_add_to_list(uuid,uuid): authenticated grant; anon and service_role denied');
select ok(has_function_privilege('authenticated','public.change_item_quantity(uuid,integer)','EXECUTE') and not has_function_privilege('anon','public.change_item_quantity(uuid,integer)','EXECUTE') and not has_function_privilege('service_role','public.change_item_quantity(uuid,integer)','EXECUTE'), 'change_item_quantity(uuid,integer): authenticated grant; anon and service_role denied');
select ok(has_function_privilege('authenticated','public.change_quick_add_quantity(uuid,integer)','EXECUTE') and not has_function_privilege('anon','public.change_quick_add_quantity(uuid,integer)','EXECUTE') and not has_function_privilege('service_role','public.change_quick_add_quantity(uuid,integer)','EXECUTE'), 'change_quick_add_quantity(uuid,integer): authenticated grant; anon and service_role denied');
select ok(has_function_privilege('authenticated','public.clear_completed_items(uuid)','EXECUTE') and not has_function_privilege('anon','public.clear_completed_items(uuid)','EXECUTE') and not has_function_privilege('service_role','public.clear_completed_items(uuid)','EXECUTE'), 'clear_completed_items(uuid): authenticated grant; anon and service_role denied');
select ok(has_function_privilege('authenticated','public.delete_grocery_list(uuid)','EXECUTE') and not has_function_privilege('anon','public.delete_grocery_list(uuid)','EXECUTE') and not has_function_privilege('service_role','public.delete_grocery_list(uuid)','EXECUTE'), 'delete_grocery_list(uuid): authenticated grant; anon and service_role denied');
select ok(has_function_privilege('authenticated','public.ensure_default_list()','EXECUTE') and not has_function_privilege('anon','public.ensure_default_list()','EXECUTE') and not has_function_privilege('service_role','public.ensure_default_list()','EXECUTE'), 'ensure_default_list(): authenticated grant; anon and service_role denied');
select ok((select prosecdef and 'search_path=""' = any(proconfig) from pg_proc where oid = 'public.delete_grocery_list(uuid)'::regprocedure), 'delete_grocery_list(uuid): security definer with empty search path');
select ok((select prosecdef and 'search_path=""' = any(proconfig) from pg_proc where oid = 'public.ensure_default_list()'::regprocedure), 'ensure_default_list(): security definer with empty search path');

-- Real anonymous access attempts
reset role;
set local request.jwt.claims = '{"role":"anon"}';
set local role anon;
select throws_ok($sql$select * from public.lists$sql$, '42501', null::text, 'anon cannot read lists');
select throws_ok($sql$select * from public.items$sql$, '42501', null::text, 'anon cannot read items');
select throws_ok($sql$select * from public.quick_add_items$sql$, '42501', null::text, 'anon cannot read quick_add_items');
select throws_ok($sql$select * from public.item_category_preferences$sql$, '42501', null::text, 'anon cannot read item_category_preferences');
select throws_ok($sql$select * from public.item_categories$sql$, '42501', null::text, 'anon cannot read item_categories');
select throws_ok($sql$select * from public.ensure_default_list()$sql$, '42501', null::text, 'anon cannot initialize a household');
select throws_ok($sql$select public.delete_grocery_list('00000000-0000-4000-8000-000000005501')$sql$, '42501', null::text, 'anon cannot execute delete RPC');

reset role;
select * from finish();
rollback;
