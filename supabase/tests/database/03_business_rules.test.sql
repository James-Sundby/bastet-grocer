-- Local disposable database only. Fixtures and test changes are rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions, pg_catalog;
select plan(40);

insert into public.lists (id, org_id, title, created_by) values
 ('00000000-0000-4000-8000-000000005501', 'org_pgtap_bastet_a', 'Test A', 'user_pgtap_admin_a'),
 ('00000000-0000-4000-8000-000000005502', 'org_pgtap_bastet_a', 'Test A spare', 'user_pgtap_admin_a'),
 ('00000000-0000-4000-8000-000000005503', 'org_pgtap_bastet_b', 'Test B', 'user_pgtap_admin_b');
insert into public.items (id, list_id, org_id, name, name_key, quantity, category, completed) values
 ('00000000-0000-4000-8000-000000005511', '00000000-0000-4000-8000-000000005501', 'org_pgtap_bastet_a', 'Milk', 'ignored', 2, 'dairy', false),
 ('00000000-0000-4000-8000-000000005512', '00000000-0000-4000-8000-000000005503', 'org_pgtap_bastet_b', 'Bread', 'ignored', 3, 'bakery', false),
 ('00000000-0000-4000-8000-000000005513', '00000000-0000-4000-8000-000000005502', 'org_pgtap_bastet_a', 'Spare', 'ignored', 1, 'other', true);
insert into public.quick_add_items (id, user_id, name, name_key, quantity, category) values
 ('00000000-0000-4000-8000-000000005521', 'user_pgtap_admin_a', 'Eggs', 'ignored', 2, 'dairy'),
 ('00000000-0000-4000-8000-000000005522', 'user_pgtap_member_a', 'Apples', 'ignored', 3, 'produce');
insert into public.item_category_preferences (org_id, name_key, category) values
 ('org_pgtap_bastet_a', 'Milk', 'dairy'), ('org_pgtap_bastet_b', 'Bread', 'bakery');

-- RPCs and constraints under real authenticated role
reset role;
set local request.jwt.claims = '{"role":"authenticated","sub":"user_pgtap_admin_a","org_id":"org_pgtap_bastet_a","org_role":"org:admin"}';
set local role authenticated;
select is((select quantity from public.add_or_increment_item('00000000-0000-4000-8000-000000005501','  MILK  ',3,'dairy',' new note ')), 5, 'normalized duplicate increments existing item');
select is((select note from public.items where id='00000000-0000-4000-8000-000000005511'), 'new note'::text, 'nonempty note replaces old note');
select is((select count(*) from public.items where list_id='00000000-0000-4000-8000-000000005501' and name_key='milk'), 1::bigint, 'normalized duplicate does not create second row');
select throws_ok($sql$insert into public.items(list_id,org_id,name,quantity,category) values ('00000000-0000-4000-8000-000000005501','org_pgtap_bastet_a','  MILK ',1,'dairy')$sql$, '23505', null::text, 'direct insert cannot bypass normalized uniqueness');
select throws_ok($sql$insert into public.items(list_id,org_id,name,quantity,category) values ('00000000-0000-4000-8000-000000005501','org_pgtap_bastet_a','Invalid quantity',0,'other')$sql$, '23514', null::text, 'direct item quantity 0 rejected');
select throws_ok($sql$insert into public.items(list_id,org_id,name,quantity,category) values ('00000000-0000-4000-8000-000000005501','org_pgtap_bastet_a','Invalid quantity',100,'other')$sql$, '23514', null::text, 'direct item quantity 100 rejected');
select throws_ok($sql$insert into public.items(list_id,org_id,name,quantity,category) values ('00000000-0000-4000-8000-000000005501','org_pgtap_bastet_a','   ',1,'other')$sql$, '23514', null::text, 'blank normalized item name rejected');
select throws_ok($sql$insert into public.items(list_id,org_id,name,quantity,category) values ('00000000-0000-4000-8000-000000005501','org_pgtap_bastet_a',repeat('x',51),1,'other')$sql$, '23514', null::text, 'oversized item name rejected');
select throws_ok($sql$insert into public.items(list_id,org_id,name,quantity,category,note) values ('00000000-0000-4000-8000-000000005501','org_pgtap_bastet_a','Long note',1,'other',repeat('x',121))$sql$, '23514', null::text, 'oversized item note rejected');
select throws_ok($sql$insert into public.items(list_id,org_id,name,quantity,category) values ('00000000-0000-4000-8000-000000005501','org_pgtap_bastet_a','Invalid category',1,'not-a-category')$sql$, '23503', null::text, 'invalid category foreign key rejected');
select throws_ok($sql$insert into public.items(list_id,org_id,name,quantity,category) values ('00000000-0000-4000-8000-000000005503','org_pgtap_bastet_a','Wrong list',1,'other')$sql$, '23503', null::text, 'composite foreign key prevents cross-household item/list relationship');
select throws_ok($sql$insert into public.lists(org_id,title) values ('org_pgtap_bastet_a','   ')$sql$, '23514', null::text, 'blank list title rejected');
select throws_ok($sql$insert into public.lists(org_id,title) values ('org_pgtap_bastet_a',repeat('x',51))$sql$, '23514', null::text, 'oversized list title rejected');
select throws_ok($sql$select * from public.change_item_quantity('00000000-0000-4000-8000-000000005511',2)$sql$, 'P0001', 'Quantity change must be -1 or 1.', 'invalid item quantity delta rejected');
select is((select quantity from public.change_item_quantity('00000000-0000-4000-8000-000000005511',-1)), 4, 'valid decrement succeeds');
select is((select name from public.add_or_increment_item('00000000-0000-4000-8000-000000005501','Baker''s <b>Bread</b>',1,'bakery','''; select 1; -- <img src=x>')), 'Baker''s <b>Bread</b>'::text, 'apostrophe and HTML-like name stored as literal text');
select is((select note from public.items where list_id='00000000-0000-4000-8000-000000005501' and name='Baker''s <b>Bread</b>'), '''; select 1; -- <img src=x>'::text, 'SQL-like note preserved as ordinary text');
select is((select action from public.add_or_increment_quick_add_item('EGGS',2,'dairy')), 'updated'::text, 'Quick Add duplicate increments existing row');
select is((select quantity from public.quick_add_items where id='00000000-0000-4000-8000-000000005521'), 4, 'Quick Add quantity increment persisted');
select throws_ok($sql$select * from public.add_or_increment_quick_add_item('Eggs',99,'dairy')$sql$, 'P0001', 'Quantity must stay between 1 and 99.', 'Quick Add combined quantity overflow rejected');
select is((select quantity from public.quick_add_items where id='00000000-0000-4000-8000-000000005521'), 4, 'rejected Quick Add overflow leaves quantity unchanged');
select throws_ok($sql$select * from public.add_or_increment_quick_add_item('Bad',0,'other')$sql$, 'P0001', 'Quantity must stay between 1 and 99.', 'Quick Add rejects invalid quantity');
select throws_ok($sql$select * from public.change_quick_add_quantity('00000000-0000-4000-8000-000000005521',2)$sql$, 'P0001', 'Quantity change must be -1 or 1.', 'invalid Quick Add delta rejected');
select is((select quantity from public.change_quick_add_quantity('00000000-0000-4000-8000-000000005521',1)), 5, 'valid Quick Add increment succeeds');
select is(public.clear_completed_items('00000000-0000-4000-8000-000000005502'), 1, 'clear completed returns number deleted');
select is(public.clear_completed_items('00000000-0000-4000-8000-000000005502'), 0, 'clear completed returns zero when nothing remains');
select throws_ok($sql$update public.quick_add_items set quantity=100 where id='00000000-0000-4000-8000-000000005521'$sql$, '23514', null::text, 'direct Quick Add quantity limit enforced');
select throws_ok($sql$update public.quick_add_items set category='not-a-category' where id='00000000-0000-4000-8000-000000005521'$sql$, '23503', null::text, 'direct Quick Add category foreign key enforced');
select throws_ok($sql$update public.item_category_preferences set category='not-a-category' where org_id='org_pgtap_bastet_a' and name_key='milk'$sql$, '23503', null::text, 'category preference foreign key enforced');

-- Default-list initializer in a new fictional household
reset role;
set local request.jwt.claims = '{"role":"authenticated","sub":"user_pgtap_member_a","o":{"id":"org_pgtap_bastet_empty","rol":"member"}}';
set local role authenticated;
select is((select title from public.ensure_default_list()), 'Shopping List'::text, 'member can initialize default list through RPC');
select is((select id from public.ensure_default_list()), (select id from public.lists where org_id='org_pgtap_bastet_empty'), 'repeated initialization returns existing list');
select is((select count(*) from public.lists where org_id='org_pgtap_bastet_empty'), 1::bigint, 'repeated initialization leaves exactly one list');

-- Existing behaviour intentionally slated for change in 5.5.2
reset role;
set local request.jwt.claims = '{"role":"authenticated","sub":"user_pgtap_admin_a","org_id":"org_pgtap_bastet_a","org_role":"org:admin"}';
set local role authenticated;
select is((select quantity from public.add_or_increment_item('00000000-0000-4000-8000-000000005501','Baseline clamp',100,'other')), 99, 'CURRENT: initial quantity over 99 clamps to 99');
select is((select quantity from public.add_or_increment_item('00000000-0000-4000-8000-000000005501','Baseline clamp',1,'other')), 99, 'CURRENT: combined quantity over 99 clamps to 99');
select throws_ok($sql$select * from public.change_item_quantity((select id from public.items where list_id='00000000-0000-4000-8000-000000005501' and name='Baseline clamp'),1)$sql$, 'P0001', 'Item not found or quantity must stay between 1 and 99.', 'CURRENT: quantity maximum produces ambiguous error');
select is((select quantity from public.add_or_increment_item('00000000-0000-4000-8000-000000005501','Baseline minimum',0,'other')), 1, 'CURRENT: zero initial quantity clamps to 1');
select throws_ok($sql$select * from public.change_item_quantity((select id from public.items where list_id='00000000-0000-4000-8000-000000005501' and name='Baseline minimum'),-1)$sql$, 'P0001', 'Item not found or quantity must stay between 1 and 99.', 'CURRENT: quantity minimum produces ambiguous error');
select is((select completed from public.add_or_increment_item('00000000-0000-4000-8000-000000005501','Baseline checked',1,'other','',true)), true, 'completed fixture inserted');
select is((select completed from public.add_or_increment_item('00000000-0000-4000-8000-000000005501','Baseline checked',1,'other','',false)), true, 'CURRENT: adding an existing completed item leaves it checked');
select throws_ok($sql$select * from public.change_item_quantity('00000000-0000-4000-8000-000000005599',1)$sql$, 'P0001', 'Item not found or quantity must stay between 1 and 99.', 'CURRENT: missing item produces same ambiguous error');

reset role;
select * from finish();
rollback;
