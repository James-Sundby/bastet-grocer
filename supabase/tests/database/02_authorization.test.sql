-- Local disposable database only. Fixtures and test changes are rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions, pg_catalog;
select plan(65);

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

-- Household A member (nested Clerk claims)
reset role;
set local request.jwt.claims = '{"role":"authenticated","sub":"user_pgtap_member_a","o":{"id":"org_pgtap_bastet_a","rol":"member"}}';
set local role authenticated;
select is(public.current_org_id(), 'org_pgtap_bastet_a'::text, 'nested Clerk organization ID is recognized');
select is(public.current_org_role(), 'member'::text, 'nested Clerk role is recognized');
select is((select count(*) from public.lists where id in ('00000000-0000-4000-8000-000000005501','00000000-0000-4000-8000-000000005502','00000000-0000-4000-8000-000000005503')), 2::bigint, 'member sees only own household lists');
select is((select count(*) from public.items where id in ('00000000-0000-4000-8000-000000005511','00000000-0000-4000-8000-000000005512','00000000-0000-4000-8000-000000005513')), 2::bigint, 'member sees only own household items');
select is((select count(*) from public.item_category_preferences where org_id in ('org_pgtap_bastet_a','org_pgtap_bastet_b')), 1::bigint, 'member sees only own household preferences');
select is((select count(*) from public.quick_add_items where id in ('00000000-0000-4000-8000-000000005521','00000000-0000-4000-8000-000000005522')), 1::bigint, 'member sees own personal Quick Adds only');
select is((select count(*) from public.item_categories where value = 'dairy'), 1::bigint, 'authenticated member can read categories');
with affected as (update public.items set completed = true where id = '00000000-0000-4000-8000-000000005511' returning 1)
select is(count(*), 1::bigint, 'member can complete own household item') from affected;
with affected as (update public.items set quantity = 4 where id = '00000000-0000-4000-8000-000000005512' returning 1)
select is(count(*), 0::bigint, 'member cannot update another household item') from affected;
with affected as (delete from public.items where id = '00000000-0000-4000-8000-000000005511' returning 1)
select is(count(*), 0::bigint, 'member cannot delete own household item') from affected;
with affected as (update public.lists set title = 'Denied' where id = '00000000-0000-4000-8000-000000005501' returning 1)
select is(count(*), 0::bigint, 'member cannot rename list') from affected;
with affected as (update public.item_category_preferences set category = 'other' where org_id = 'org_pgtap_bastet_a' and name_key = 'milk' returning 1)
select is(count(*), 0::bigint, 'member cannot update category preference') from affected;
with affected as (delete from public.item_category_preferences where org_id = 'org_pgtap_bastet_a' and name_key = 'milk' returning 1)
select is(count(*), 0::bigint, 'member cannot delete category preference') from affected;
select throws_ok($sql$insert into public.lists (org_id,title) values ('org_pgtap_bastet_a','Denied')$sql$, '42501', null::text, 'member cannot directly create a list');
select throws_ok($sql$insert into public.items (org_id,list_id,name,quantity,category) values ('org_pgtap_bastet_b','00000000-0000-4000-8000-000000005503','Denied',1,'other')$sql$, '42501', null::text, 'member cannot insert into foreign household');
select throws_ok($sql$insert into public.item_category_preferences(org_id,name_key,category) values ('org_pgtap_bastet_a','denied','other')$sql$, '42501', null::text, 'member cannot insert a category preference');
select throws_ok($sql$select public.clear_completed_items('00000000-0000-4000-8000-000000005501')$sql$, '42501', 'Only household administrators can clear completed items.', 'member cannot clear completed items');
select throws_ok($sql$select public.delete_grocery_list('00000000-0000-4000-8000-000000005502')$sql$, '42501', 'Only household administrators can delete shopping lists.', 'member cannot delete a shopping list');
select is((select quantity from public.add_or_increment_item('00000000-0000-4000-8000-000000005501','Milk',1,'dairy')), 3, 'member can increment own item through RPC');
select throws_ok($sql$select * from public.add_or_increment_item('00000000-0000-4000-8000-000000005503','Denied',1,'other')$sql$, 'P0001', 'List not found.', 'member cannot add to foreign list via RPC');
select throws_ok($sql$select * from public.change_item_quantity('00000000-0000-4000-8000-000000005512',1)$sql$, 'P0001', null::text, 'member cannot increment foreign item via RPC');
with affected as (update public.quick_add_items set quantity = 4 where id = '00000000-0000-4000-8000-000000005522' returning 1)
select is(count(*), 1::bigint, 'member can update own Quick Add') from affected;
with affected as (update public.quick_add_items set quantity = 4 where id = '00000000-0000-4000-8000-000000005521' returning 1)
select is(count(*), 0::bigint, 'member cannot update other user Quick Add') from affected;
with affected as (delete from public.quick_add_items where id = '00000000-0000-4000-8000-000000005521' returning 1)
select is(count(*), 0::bigint, 'member cannot delete other user Quick Add') from affected;
select throws_ok($sql$insert into public.quick_add_items(user_id,name,quantity,category) values ('user_pgtap_admin_a','Denied',1,'other')$sql$, '42501', null::text, 'member cannot create Quick Add for another user');
select throws_ok($sql$select * from public.add_quick_add_to_list('00000000-0000-4000-8000-000000005521','00000000-0000-4000-8000-000000005501')$sql$, 'P0001', 'Quick add item not found.', 'member cannot send another user Quick Add');
select throws_ok($sql$select * from public.add_quick_add_to_list('00000000-0000-4000-8000-000000005522','00000000-0000-4000-8000-000000005503')$sql$, 'P0001', 'List not found.', 'member cannot send own Quick Add to foreign list');
select is((select quantity from public.add_quick_add_to_list('00000000-0000-4000-8000-000000005522','00000000-0000-4000-8000-000000005501')), 4, 'member can send own Quick Add to own list');
with affected as (insert into public.quick_add_items(user_id,name,quantity,category) values ('user_pgtap_member_a','Test own quick add',1,'other') returning 1)
select is(count(*), 1::bigint, 'member can create own personal Quick Add') from affected;
with affected as (delete from public.quick_add_items where user_id='user_pgtap_member_a' and name_key='test own quick add' returning 1)
select is(count(*), 1::bigint, 'member can delete own personal Quick Add') from affected;

-- Household A administrator (flat Clerk claims)
reset role;
set local request.jwt.claims = '{"role":"authenticated","sub":"user_pgtap_admin_a","org_id":"org_pgtap_bastet_a","org_role":"org:admin"}';
set local role authenticated;
select ok(public.is_current_org_admin(), 'flat admin role recognized');
with affected as (insert into public.lists(org_id,title) values ('org_pgtap_bastet_a','New test list') returning 1)
select is(count(*), 1::bigint, 'administrator can create own list') from affected;
select ok(public.delete_grocery_list((select id from public.lists where org_id='org_pgtap_bastet_a' and title='New test list')) is not null, 'administrator can remove newly created list through RPC');
with affected as (insert into public.item_category_preferences(org_id,name_key,category) values ('org_pgtap_bastet_a','test preference','other') returning 1)
select is(count(*), 1::bigint, 'administrator can create own preference') from affected;
with affected as (delete from public.item_category_preferences where org_id='org_pgtap_bastet_a' and name_key='test preference' returning 1)
select is(count(*), 1::bigint, 'administrator can delete own preference') from affected;
select is((select count(*) from public.quick_add_items where id in ('00000000-0000-4000-8000-000000005521','00000000-0000-4000-8000-000000005522')), 1::bigint, 'administrator cannot read another member Quick Add');
with affected as (update public.lists set title = 'Renamed' where id = '00000000-0000-4000-8000-000000005501' returning 1)
select is(count(*), 1::bigint, 'administrator can rename own list') from affected;
with affected as (update public.lists set title = 'Denied' where id = '00000000-0000-4000-8000-000000005503' returning 1)
select is(count(*), 0::bigint, 'administrator cannot rename foreign list') from affected;
with affected as (delete from public.items where id = '00000000-0000-4000-8000-000000005512' returning 1)
select is(count(*), 0::bigint, 'administrator cannot delete foreign item') from affected;
with affected as (update public.item_category_preferences set category='other' where org_id='org_pgtap_bastet_a' and name_key='milk' returning 1)
select is(count(*), 1::bigint, 'administrator can update own category preference') from affected;
with affected as (update public.item_category_preferences set category='other' where org_id='org_pgtap_bastet_b' and name_key='bread' returning 1)
select is(count(*), 0::bigint, 'administrator cannot update foreign preference') from affected;
with affected as (delete from public.item_category_preferences where org_id='org_pgtap_bastet_b' and name_key='bread' returning 1)
select is(count(*), 0::bigint, 'administrator cannot delete foreign preference') from affected;
select throws_ok($sql$select public.delete_grocery_list('00000000-0000-4000-8000-000000005503')$sql$, 'P0001', 'Shopping list not found.', 'security-definer delete cannot reach foreign list');
select throws_ok($sql$select public.clear_completed_items('00000000-0000-4000-8000-000000005503')$sql$, 'P0001', 'List not found.', 'administrator cannot clear foreign list');
select throws_ok($sql$delete from public.lists where id = '00000000-0000-4000-8000-000000005502'$sql$, '42501', null::text, 'administrator cannot bypass list deletion RPC');
select throws_ok($sql$update public.items set org_id = 'org_pgtap_bastet_b' where id = '00000000-0000-4000-8000-000000005511'$sql$, '42501', null::text, 'administrator cannot change item ownership directly');
select throws_ok($sql$update public.quick_add_items set user_id = 'user_pgtap_member_a' where id = '00000000-0000-4000-8000-000000005521'$sql$, '42501', null::text, 'administrator cannot transfer Quick Add ownership');
select is(public.delete_grocery_list('00000000-0000-4000-8000-000000005502'), '00000000-0000-4000-8000-000000005502'::uuid, 'administrator can delete a non-final own list');
select is((select count(*) from public.items where id = '00000000-0000-4000-8000-000000005513'), 0::bigint, 'list deletion cascades to its items');
select throws_ok($sql$select public.delete_grocery_list('00000000-0000-4000-8000-000000005501')$sql$, 'P0001', 'Every household needs at least one shopping list.', 'administrator cannot delete last list');

-- Household B administrator and unsupported/no household contexts
reset role;
set local request.jwt.claims = '{"role":"authenticated","sub":"user_pgtap_admin_b","o":{"id":"org_pgtap_bastet_b","rol":"admin"}}';
set local role authenticated;
select is((select count(*) from public.lists where id in ('00000000-0000-4000-8000-000000005501','00000000-0000-4000-8000-000000005503')), 1::bigint, 'other household sees only own list');
select is((select count(*) from public.items where id in ('00000000-0000-4000-8000-000000005511','00000000-0000-4000-8000-000000005512')), 1::bigint, 'other household sees only own item');
select is((select count(*) from public.item_category_preferences where org_id in ('org_pgtap_bastet_a','org_pgtap_bastet_b')), 1::bigint, 'other household sees only own preference');
select is((select count(*) from public.quick_add_items where id in ('00000000-0000-4000-8000-000000005521','00000000-0000-4000-8000-000000005522')), 0::bigint, 'other user sees neither personal Quick Add');
reset role;
set local request.jwt.claims = '{"role":"authenticated","sub":"user_pgtap_member_a","o":{"id":"org_pgtap_bastet_a","rol":"viewer"}}';
set local role authenticated;
select throws_ok($sql$select * from public.add_or_increment_item('00000000-0000-4000-8000-000000005501','Denied',1,'other')$sql$, '42501', null::text, 'unsupported role cannot mutate via item RPC');
select throws_ok($sql$select * from public.ensure_default_list()$sql$, '42501', null::text, 'unsupported role cannot initialize household');
reset role;
set local request.jwt.claims = '{"role":"authenticated","sub":"user_pgtap_member_a"}';
set local role authenticated;
select is((select count(*) from public.lists where id in ('00000000-0000-4000-8000-000000005501','00000000-0000-4000-8000-000000005503')), 0::bigint, 'authenticated user without org sees no household lists');
select is((select count(*) from public.items where id in ('00000000-0000-4000-8000-000000005511','00000000-0000-4000-8000-000000005512')), 0::bigint, 'authenticated user without org sees no household items');
select is((select count(*) from public.quick_add_items where id = '00000000-0000-4000-8000-000000005522'), 1::bigint, 'personal Quick Adds remain available without org');
select throws_ok($sql$select * from public.ensure_default_list()$sql$, '42501', null::text, 'no household cannot initialize list');

-- Verify stored data using owner after attempted attacks
reset role;
select is((select quantity from public.items where id='00000000-0000-4000-8000-000000005512'), 3, 'foreign item remains unchanged');
select is((select title from public.lists where id='00000000-0000-4000-8000-000000005503'), 'Test B'::text, 'foreign list remains unchanged');
select is((select category from public.item_category_preferences where org_id='org_pgtap_bastet_b' and name_key='bread'), 'bakery'::text, 'foreign preference remains unchanged');
select is((select quantity from public.quick_add_items where id='00000000-0000-4000-8000-000000005521'), 2, 'other user Quick Add remains unchanged');
select is((select count(*) from public.items where id='00000000-0000-4000-8000-000000005513'), 0::bigint, 'cascade verified without RLS hiding rows');

reset role;
select * from finish();
rollback;
