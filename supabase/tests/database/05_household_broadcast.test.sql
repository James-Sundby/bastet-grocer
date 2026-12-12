-- Disposable local stack only. Connect a Realtime client first to initialize
-- today's message partition. No committed broadcasts leave this transaction.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions, pg_catalog;
select plan(20);

select is((select count(*) from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public'
      and tablename in ('lists','items')), 0::bigint, 'no legacy grocery publication');
select ok((select relrowsecurity from pg_class where oid = 'realtime.messages'::regclass),
    'Realtime messages have RLS');
select ok((select prosecdef and 'search_path=""' = any(proconfig)
    from pg_proc where oid = 'public.bastet_notify_household()'::regprocedure),
    'sender has a fixed empty search path');
select ok(not exists (select from unnest(array['authenticated','anon','service_role']) r
    where has_function_privilege(r,'public.bastet_notify_household()','execute')),
    'no direct client execution');

insert into public.lists (id,org_id,title,created_by) values
 ('00000000-0000-4000-8000-000000005901','org_tap_rt_a','One','user_a'),
 ('00000000-0000-4000-8000-000000005902','org_tap_rt_b','Two','user_b');
insert into public.items (id,list_id,org_id,name,quantity,category) values
 ('00000000-0000-4000-8000-000000005911','00000000-0000-4000-8000-000000005901','org_tap_rt_a','Milk',2,'dairy'),
 ('00000000-0000-4000-8000-000000005912','00000000-0000-4000-8000-000000005902','org_tap_rt_b','Bread',3,'bakery');

select is((select count(*) from realtime.messages where topic in
    ('bastet:items:org_tap_rt_a','bastet:lists:org_tap_rt_a','bastet:items:org_tap_rt_b','bastet:lists:org_tap_rt_b')),
    4::bigint,'both tables broadcast inserts in each household');

set local request.jwt.claims = '{"role":"authenticated","sub":"user_a","o":{"id":"org_tap_rt_a","rol":"member"}}';
set local role authenticated;
update public.items set quantity=4 where id='00000000-0000-4000-8000-000000005911';
reset role;
update public.lists set title='New' where id='00000000-0000-4000-8000-000000005901';
select is((select count(*) from realtime.messages where topic in
    ('bastet:items:org_tap_rt_a','bastet:lists:org_tap_rt_a')), 4::bigint,
    'both updates notify A, including an authenticated member write');
delete from public.lists where id='00000000-0000-4000-8000-000000005901';
select is((select count(*) from realtime.messages where topic='bastet:items:org_tap_rt_a'),
    3::bigint,'cascaded item DELETE uses the old household');
select is((select count(*) from realtime.messages where topic='bastet:lists:org_tap_rt_a'),
    3::bigint,'list DELETE uses the old household');
-- Some Realtime versions attach the message UUID to an empty object.
select ok((select bool_and((private and extension='broadcast' and event='changed'
    and (payload='{}'::jsonb or payload=jsonb_build_object('id',id))) is true)
    from realtime.messages where topic in ('bastet:items:org_tap_rt_a','bastet:lists:org_tap_rt_a',
        'bastet:items:org_tap_rt_b','bastet:lists:org_tap_rt_b')),
    'only a private invalidation and optional transport UUID');

-- Model the topic and extension rows that Realtime inserts for join checks.
insert into realtime.messages (topic,extension) values
 ('bastet:items:org_tap_rt_a','presence'),
 ('bastet:items:org_tap_rt_a:extra','broadcast');
set local role authenticated;
set local realtime.topic = 'bastet:items:org_tap_rt_a';
select is((select count(*) from realtime.messages),3::bigint,
    'member can only receive the requested household topic and broadcast extension');
select throws_ok($sql$insert into realtime.messages (topic,extension,event,private)
    values ('bastet:items:org_tap_rt_a','broadcast','changed',true)$sql$,
    '42501',null::text,'client cannot publish an invalidation');
set local realtime.topic = 'bastet:lists:org_tap_rt_a';
select is((select count(*) from realtime.messages),3::bigint,'member reads list topic');
set local realtime.topic = 'bastet:items:org_tap_rt_b';
select is((select count(*) from realtime.messages),0::bigint,'member denied foreign items');
set local realtime.topic = 'bastet:lists:org_tap_rt_b';
select is((select count(*) from realtime.messages),0::bigint,'member denied foreign lists');
set local realtime.topic = 'bastet:items:org_tap_rt_a:extra';
select is((select count(*) from realtime.messages),0::bigint,'exact topic required');

set local request.jwt.claims = '{"role":"authenticated","sub":"user_b","org_id":"org_tap_rt_b","org_role":"org:admin"}';
set local realtime.topic = 'bastet:lists:org_tap_rt_b';
select is((select count(*) from realtime.messages),1::bigint,'flat admin claims accepted');
set local realtime.topic = 'bastet:lists:org_tap_rt_a';
select is((select count(*) from realtime.messages),0::bigint,'admin denied foreign household');
set local request.jwt.claims = '{"role":"authenticated","sub":"user_a","org_id":"org_tap_rt_a","org_role":"guest"}';
select is((select count(*) from realtime.messages),0::bigint,'unsupported role denied');
set local request.jwt.claims = '{"role":"authenticated","sub":"user_a","org_role":"admin"}';
select is((select count(*) from realtime.messages),0::bigint,'absent household denied');
set local request.jwt.claims = '{"role":"authenticated","org_id":"org_tap_rt_a","org_role":"admin"}';
select is((select count(*) from realtime.messages),0::bigint,'absent subject denied');
reset role;
select * from finish();
rollback;
