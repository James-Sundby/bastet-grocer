-- Local disposable database only. All fixtures are rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions, pg_catalog;
select plan(87);

-- Effective column privileges, including inherited table grants.
select ok(not has_column_privilege('authenticated', 'public.lists', 'id', 'INSERT'), 'lists.id: INSERT denied');
select ok( has_column_privilege('authenticated', 'public.lists', 'org_id', 'INSERT'), 'lists.org_id: INSERT allowed');
select ok( has_column_privilege('authenticated', 'public.lists', 'title', 'INSERT'), 'lists.title: INSERT allowed');
select ok(not has_column_privilege('authenticated', 'public.lists', 'created_by', 'INSERT'), 'lists.created_by: INSERT denied');
select ok(not has_column_privilege('authenticated', 'public.lists', 'created_at', 'INSERT'), 'lists.created_at: INSERT denied');
select ok(not has_column_privilege('authenticated', 'public.lists', 'updated_at', 'INSERT'), 'lists.updated_at: INSERT denied');
select ok(not has_column_privilege('authenticated', 'public.lists', 'id', 'UPDATE'), 'lists.id: UPDATE denied');
select ok(not has_column_privilege('authenticated', 'public.lists', 'org_id', 'UPDATE'), 'lists.org_id: UPDATE denied');
select ok( has_column_privilege('authenticated', 'public.lists', 'title', 'UPDATE'), 'lists.title: UPDATE allowed');
select ok(not has_column_privilege('authenticated', 'public.lists', 'created_by', 'UPDATE'), 'lists.created_by: UPDATE denied');
select ok(not has_column_privilege('authenticated', 'public.lists', 'created_at', 'UPDATE'), 'lists.created_at: UPDATE denied');
select ok(not has_column_privilege('authenticated', 'public.lists', 'updated_at', 'UPDATE'), 'lists.updated_at: UPDATE denied');
select ok(not has_table_privilege('authenticated', 'public.lists', 'INSERT,UPDATE'), 'lists: no unrestricted INSERT or UPDATE grant');
select ok(not has_any_column_privilege('anon', 'public.lists', 'INSERT,UPDATE'), 'lists: no anonymous column writes');
select ok(not has_any_column_privilege('service_role', 'public.lists', 'INSERT,UPDATE'), 'lists: no service role column writes');
select ok(not has_column_privilege('authenticated', 'public.quick_add_items', 'id', 'INSERT'), 'quick_add_items.id: INSERT denied');
select ok( has_column_privilege('authenticated', 'public.quick_add_items', 'user_id', 'INSERT'), 'quick_add_items.user_id: INSERT allowed');
select ok( has_column_privilege('authenticated', 'public.quick_add_items', 'name', 'INSERT'), 'quick_add_items.name: INSERT allowed');
select ok( has_column_privilege('authenticated', 'public.quick_add_items', 'name_key', 'INSERT'), 'quick_add_items.name_key: INSERT allowed');
select ok( has_column_privilege('authenticated', 'public.quick_add_items', 'quantity', 'INSERT'), 'quick_add_items.quantity: INSERT allowed');
select ok( has_column_privilege('authenticated', 'public.quick_add_items', 'category', 'INSERT'), 'quick_add_items.category: INSERT allowed');
select ok( has_column_privilege('authenticated', 'public.quick_add_items', 'note', 'INSERT'), 'quick_add_items.note: INSERT allowed');
select ok(not has_column_privilege('authenticated', 'public.quick_add_items', 'created_at', 'INSERT'), 'quick_add_items.created_at: INSERT denied');
select ok(not has_column_privilege('authenticated', 'public.quick_add_items', 'updated_at', 'INSERT'), 'quick_add_items.updated_at: INSERT denied');
select ok(not has_column_privilege('authenticated', 'public.quick_add_items', 'id', 'UPDATE'), 'quick_add_items.id: UPDATE denied');
select ok(not has_column_privilege('authenticated', 'public.quick_add_items', 'user_id', 'UPDATE'), 'quick_add_items.user_id: UPDATE denied');
select ok( has_column_privilege('authenticated', 'public.quick_add_items', 'name', 'UPDATE'), 'quick_add_items.name: UPDATE allowed');
select ok( has_column_privilege('authenticated', 'public.quick_add_items', 'name_key', 'UPDATE'), 'quick_add_items.name_key: UPDATE allowed');
select ok( has_column_privilege('authenticated', 'public.quick_add_items', 'quantity', 'UPDATE'), 'quick_add_items.quantity: UPDATE allowed');
select ok( has_column_privilege('authenticated', 'public.quick_add_items', 'category', 'UPDATE'), 'quick_add_items.category: UPDATE allowed');
select ok( has_column_privilege('authenticated', 'public.quick_add_items', 'note', 'UPDATE'), 'quick_add_items.note: UPDATE allowed');
select ok(not has_column_privilege('authenticated', 'public.quick_add_items', 'created_at', 'UPDATE'), 'quick_add_items.created_at: UPDATE denied');
select ok(not has_column_privilege('authenticated', 'public.quick_add_items', 'updated_at', 'UPDATE'), 'quick_add_items.updated_at: UPDATE denied');
select ok(not has_table_privilege('authenticated', 'public.quick_add_items', 'INSERT,UPDATE'), 'quick_add_items: no unrestricted INSERT or UPDATE grant');
select ok(not has_any_column_privilege('anon', 'public.quick_add_items', 'INSERT,UPDATE'), 'quick_add_items: no anonymous column writes');
select ok(not has_any_column_privilege('service_role', 'public.quick_add_items', 'INSERT,UPDATE'), 'quick_add_items: no service role column writes');
select ok( has_column_privilege('authenticated', 'public.item_category_preferences', 'org_id', 'INSERT'), 'item_category_preferences.org_id: INSERT allowed');
select ok( has_column_privilege('authenticated', 'public.item_category_preferences', 'name_key', 'INSERT'), 'item_category_preferences.name_key: INSERT allowed');
select ok( has_column_privilege('authenticated', 'public.item_category_preferences', 'category', 'INSERT'), 'item_category_preferences.category: INSERT allowed');
select ok(not has_column_privilege('authenticated', 'public.item_category_preferences', 'created_at', 'INSERT'), 'item_category_preferences.created_at: INSERT denied');
select ok(not has_column_privilege('authenticated', 'public.item_category_preferences', 'updated_at', 'INSERT'), 'item_category_preferences.updated_at: INSERT denied');
select ok( has_column_privilege('authenticated', 'public.item_category_preferences', 'org_id', 'UPDATE'), 'item_category_preferences.org_id: UPDATE allowed');
select ok( has_column_privilege('authenticated', 'public.item_category_preferences', 'name_key', 'UPDATE'), 'item_category_preferences.name_key: UPDATE allowed');
select ok( has_column_privilege('authenticated', 'public.item_category_preferences', 'category', 'UPDATE'), 'item_category_preferences.category: UPDATE allowed');
select ok(not has_column_privilege('authenticated', 'public.item_category_preferences', 'created_at', 'UPDATE'), 'item_category_preferences.created_at: UPDATE denied');
select ok(not has_column_privilege('authenticated', 'public.item_category_preferences', 'updated_at', 'UPDATE'), 'item_category_preferences.updated_at: UPDATE denied');
select ok(not has_table_privilege('authenticated', 'public.item_category_preferences', 'INSERT,UPDATE'), 'item_category_preferences: no unrestricted INSERT or UPDATE grant');
select ok(not has_any_column_privilege('anon', 'public.item_category_preferences', 'INSERT,UPDATE'), 'item_category_preferences: no anonymous column writes');
select ok(not has_any_column_privilege('service_role', 'public.item_category_preferences', 'INSERT,UPDATE'), 'item_category_preferences: no service role column writes');
select ok(not has_function_privilege('authenticated','public.protect_category_preference_identity()','EXECUTE') and not has_function_privilege('anon','public.protect_category_preference_identity()','EXECUTE') and not has_function_privilege('service_role','public.protect_category_preference_identity()','EXECUTE'), 'identity trigger function has no application execute grants');
select ok((select not prosecdef and 'search_path=""' = any(proconfig) from pg_proc where oid = 'public.protect_category_preference_identity()'::regprocedure), 'identity trigger function is invoker with empty search path');

-- Fixtures as the test runner; mutations below use a real authenticated role.
insert into public.lists (id, org_id, title, created_by) values
 ('00000000-0000-4000-8000-000000005541','org_pgtap_priv_a','Privilege test','user_pgtap_priv_admin');
insert into public.quick_add_items (id,user_id,name,quantity,category) values
 ('00000000-0000-4000-8000-000000005542','user_pgtap_priv_admin','Eggs',2,'dairy');
insert into public.item_category_preferences (org_id,name_key,category) values
 ('org_pgtap_priv_a','Milk','dairy');
set local request.jwt.claims = '{"role":"authenticated","sub":"user_pgtap_priv_admin","o":{"id":"org_pgtap_priv_a","rol":"admin"}}';
set local role authenticated;

-- Real list writes and creator attribution.
select throws_ok($sql$update public.lists set id='00000000-0000-4000-8000-000000005549' where id='00000000-0000-4000-8000-000000005541'$sql$, '42501', null::text, 'admin cannot update lists.id');
select throws_ok($sql$update public.lists set org_id='org_pgtap_priv_b' where id='00000000-0000-4000-8000-000000005541'$sql$, '42501', null::text, 'admin cannot update lists.org_id');
select throws_ok($sql$update public.lists set created_by='user_pgtap_other' where id='00000000-0000-4000-8000-000000005541'$sql$, '42501', null::text, 'admin cannot update lists.created_by');
select throws_ok($sql$update public.lists set created_at='2000-01-01T00:00:00Z' where id='00000000-0000-4000-8000-000000005541'$sql$, '42501', null::text, 'admin cannot update lists.created_at');
select throws_ok($sql$update public.lists set updated_at='2000-01-01T00:00:00Z' where id='00000000-0000-4000-8000-000000005541'$sql$, '42501', null::text, 'admin cannot update lists.updated_at');
select throws_ok($sql$insert into public.lists(org_id,title,id) values ('org_pgtap_priv_a','Denied','00000000-0000-4000-8000-000000005549')$sql$, '42501', null::text, 'admin cannot supply lists.id on insert');
select throws_ok($sql$insert into public.lists(org_id,title,created_by) values ('org_pgtap_priv_a','Denied','user_pgtap_other')$sql$, '42501', null::text, 'admin cannot supply lists.created_by on insert');
select throws_ok($sql$insert into public.lists(org_id,title,created_at) values ('org_pgtap_priv_a','Denied','2000-01-01T00:00:00Z')$sql$, '42501', null::text, 'admin cannot supply lists.created_at on insert');
select throws_ok($sql$insert into public.lists(org_id,title,updated_at) values ('org_pgtap_priv_a','Denied','2000-01-01T00:00:00Z')$sql$, '42501', null::text, 'admin cannot supply lists.updated_at on insert');
with inserted as (insert into public.lists(org_id,title) values ('org_pgtap_priv_a','Generated identity') returning id,created_by,created_at,updated_at) select ok(coalesce((select id is not null and created_by='user_pgtap_priv_admin' and created_at=updated_at from inserted),false), 'list creation generates identity, creator and timestamps');
with changed as (update public.lists set title='Renamed' where id='00000000-0000-4000-8000-000000005541' returning title,created_by,created_at,updated_at) select ok(coalesce((select title='Renamed' and created_by='user_pgtap_priv_admin' and updated_at>created_at from changed),false), 'list rename and timestamp trigger still work');

-- Real Quick Add writes and the existing invoker RPC.
select throws_ok($sql$update public.quick_add_items set id='00000000-0000-4000-8000-000000005549' where id='00000000-0000-4000-8000-000000005542'$sql$, '42501', null::text, 'user cannot update quick_add_items.id');
select throws_ok($sql$update public.quick_add_items set user_id='user_pgtap_other' where id='00000000-0000-4000-8000-000000005542'$sql$, '42501', null::text, 'user cannot update quick_add_items.user_id');
select throws_ok($sql$update public.quick_add_items set created_at='2000-01-01T00:00:00Z' where id='00000000-0000-4000-8000-000000005542'$sql$, '42501', null::text, 'user cannot update quick_add_items.created_at');
select throws_ok($sql$update public.quick_add_items set updated_at='2000-01-01T00:00:00Z' where id='00000000-0000-4000-8000-000000005542'$sql$, '42501', null::text, 'user cannot update quick_add_items.updated_at');
select throws_ok($sql$insert into public.quick_add_items(user_id,name,quantity,category,id) values ('user_pgtap_priv_admin','Denied',1,'other','00000000-0000-4000-8000-000000005549')$sql$, '42501', null::text, 'user cannot supply quick_add_items.id on insert');
select throws_ok($sql$insert into public.quick_add_items(user_id,name,quantity,category,created_at) values ('user_pgtap_priv_admin','Denied',1,'other','2000-01-01T00:00:00Z')$sql$, '42501', null::text, 'user cannot supply quick_add_items.created_at on insert');
select throws_ok($sql$insert into public.quick_add_items(user_id,name,quantity,category,updated_at) values ('user_pgtap_priv_admin','Denied',1,'other','2000-01-01T00:00:00Z')$sql$, '42501', null::text, 'user cannot supply quick_add_items.updated_at on insert');
select is((select action from public.add_or_increment_quick_add_item('New quick',1,'other')), 'created'::text, 'Quick Add creation RPC retains required insert grants');
select is((select quantity from public.add_or_increment_quick_add_item('New quick',2,'other')), 3, 'Quick Add merge RPC retains required update and locking grants');
with changed as (update public.quick_add_items set name='Large Eggs',name_key='large eggs',quantity=4,category='other',note='Test note' where id='00000000-0000-4000-8000-000000005542' returning name,name_key,quantity,category,note,user_id,created_at,updated_at) select ok(coalesce((select name='Large Eggs' and name_key='large eggs' and quantity=4 and category='other' and note='Test note' and user_id='user_pgtap_priv_admin' and updated_at>created_at from changed),false), 'Quick Add edit and timestamp trigger still work');
select is((select quantity from public.change_quick_add_quantity('00000000-0000-4000-8000-000000005542',1)),5,'Quick Add quantity RPC can still lock and update row');

-- Preserve merge-upsert payload while preventing actual key changes.
select throws_ok($sql$update public.item_category_preferences set created_at='2000-01-01T00:00:00Z' where org_id='org_pgtap_priv_a' and name_key='milk'$sql$, '42501', null::text, 'admin cannot update preference created_at');
select throws_ok($sql$insert into public.item_category_preferences(org_id,name_key,category,created_at) values ('org_pgtap_priv_a','denied','other','2000-01-01T00:00:00Z')$sql$, '42501', null::text, 'admin cannot supply preference created_at on insert');
select throws_ok($sql$update public.item_category_preferences set updated_at='2000-01-01T00:00:00Z' where org_id='org_pgtap_priv_a' and name_key='milk'$sql$, '42501', null::text, 'admin cannot update preference updated_at');
select throws_ok($sql$insert into public.item_category_preferences(org_id,name_key,category,updated_at) values ('org_pgtap_priv_a','denied','other','2000-01-01T00:00:00Z')$sql$, '42501', null::text, 'admin cannot supply preference updated_at on insert');
select throws_ok($sql$update public.item_category_preferences set org_id='org_pgtap_priv_b' where org_id='org_pgtap_priv_a' and name_key='milk'$sql$, '42501', 'Category preference identity cannot be changed.', 'admin cannot change preference org_id');
select throws_ok($sql$update public.item_category_preferences set name_key='bread' where org_id='org_pgtap_priv_a' and name_key='milk'$sql$, '42501', 'Category preference identity cannot be changed.', 'admin cannot change preference name_key');
with changed as (insert into public.item_category_preferences(org_id,name_key,category) values ('org_pgtap_priv_a','Milk','other') on conflict (org_id,name_key) do update set org_id=excluded.org_id,name_key=excluded.name_key,category=excluded.category returning org_id,name_key,category) select ok(coalesce((select org_id='org_pgtap_priv_a' and name_key='milk' and category='other' from changed),false), 'merge upsert updates existing normalized key');
with changed as (insert into public.item_category_preferences(org_id,name_key,category) values ('org_pgtap_priv_a','  PEARS  ','produce') on conflict (org_id,name_key) do update set org_id=excluded.org_id,name_key=excluded.name_key,category=excluded.category returning org_id,name_key,category) select ok(coalesce((select org_id='org_pgtap_priv_a' and name_key='pears' and category='produce' from changed),false), 'merge upsert inserts normalized key');
with changed as (insert into public.item_category_preferences(org_id,name_key,category) values ('org_pgtap_priv_a','pears','other') on conflict (org_id,name_key) do update set org_id=excluded.org_id,name_key=excluded.name_key,category=excluded.category returning org_id,name_key,category) select ok(coalesce((select org_id='org_pgtap_priv_a' and name_key='pears' and category='other' from changed),false), 'merge upsert updates new key');
with changed as (update public.item_category_preferences set name_key=' MILK ' where org_id='org_pgtap_priv_a' and name_key='milk' returning name_key) select is((select name_key from changed),'milk'::text,'normalized equivalent key assignment remains legal');
select is((select count(*) from public.item_category_preferences where org_id='org_pgtap_priv_a' and name_key in ('milk','pears')),2::bigint,'preference upserts do not duplicate rows');

reset role;
select is((select created_by from public.lists where id='00000000-0000-4000-8000-000000005541'),'user_pgtap_priv_admin'::text,'list creator remains unchanged');
select is((select user_id from public.quick_add_items where id='00000000-0000-4000-8000-000000005542'),'user_pgtap_priv_admin'::text,'Quick Add owner remains unchanged');
select is((select count(*) from public.item_category_preferences where org_id='org_pgtap_priv_b' or (org_id='org_pgtap_priv_a' and name_key='bread')),0::bigint,'no preference identity moved');
select * from finish();
rollback;
